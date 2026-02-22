import { Hono } from 'hono';
import Stripe from 'stripe';
import type { Env, Variables } from '../types';
import { CheckoutRequestSchema } from '../lib/validation/billing';
import { createStripeClient, createCheckoutSession, createPortalSession, StripeServiceError } from '../services/stripe';
import {
  handleCheckoutCompleted,
  handleSubscriptionCreatedOrUpdated,
  handleSubscriptionDeleted,
  handleInvoicePaid,
  handleInvoicePaymentFailed,
  handleInvoiceCreated,
} from '../services/billing';
import { createSupabaseAdminClient } from '../lib/supabase';

// ---------------------------------------------------------------------------
// Origin validation helpers (open-redirect prevention)
// ---------------------------------------------------------------------------

function parseAllowedOrigins(env: Env): string[] {
  const raw = env.ALLOWED_ORIGINS ?? '';
  return raw ? raw.split(',').map((o) => o.trim()).filter(Boolean) : [];
}

function isAllowedOrigin(url: string, allowedOrigins: string[]): boolean {
  try {
    const origin = new URL(url).origin;
    return allowedOrigins.includes(origin);
  } catch {
    return false;
  }
}

export const billingRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

// ---------------------------------------------------------------------------
// POST /billing/checkout — create Stripe Checkout session
// ---------------------------------------------------------------------------

billingRoutes.post('/checkout', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');
  const userEmail = c.get('userEmail');

  if (!userId || !userEmail) {
    return c.json(
      { request_id: requestId, error: 'Authentication required', code: 'UNAUTHORIZED' },
      401,
    );
  }

  // Parse and validate request body
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      { request_id: requestId, error: 'Invalid JSON body', code: 'VALIDATION_ERROR' },
      400,
    );
  }

  const parsed = CheckoutRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        request_id: requestId,
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: { issues: parsed.error.issues },
      },
      400,
    );
  }

  const { tier, success_url, cancel_url } = parsed.data;

  // Validate redirect URL origins against allowlist (open-redirect prevention)
  const allowedOrigins = parseAllowedOrigins(c.env);
  if (!isAllowedOrigin(success_url, allowedOrigins) || !isAllowedOrigin(cancel_url, allowedOrigins)) {
    return c.json(
      {
        request_id: requestId,
        error: 'success_url and cancel_url must match allowed origins',
        code: 'VALIDATION_ERROR',
      },
      400,
    );
  }

  // Look up existing Stripe customer ID
  const supabase = createSupabaseAdminClient(c.env);
  const { data: userData } = await supabase
    .from('users')
    .select('stripe_customer_id')
    .eq('id', userId)
    .single();

  const stripe = createStripeClient(c.env);

  try {
    const { url } = await createCheckoutSession(
      {
        userId,
        userEmail,
        tier,
        successUrl: success_url,
        cancelUrl: cancel_url,
        stripeCustomerId: userData?.stripe_customer_id,
      },
      stripe,
    );

    return c.json({ request_id: requestId, url });
  } catch (error) {
    if (error instanceof StripeServiceError) {
      console.error('[billing] checkout error', { requestId, message: error.message, code: error.code });
      return c.json(
        { request_id: requestId, error: 'Failed to create checkout session', code: 'INTERNAL_ERROR' },
        500,
      );
    }
    throw error;
  }
});

// ---------------------------------------------------------------------------
// GET /billing/portal — create Stripe Customer Portal session
// ---------------------------------------------------------------------------

billingRoutes.get('/portal', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  if (!userId) {
    return c.json(
      { request_id: requestId, error: 'Authentication required', code: 'UNAUTHORIZED' },
      401,
    );
  }

  // Look up Stripe customer ID
  const supabase = createSupabaseAdminClient(c.env);
  const { data: userData } = await supabase
    .from('users')
    .select('stripe_customer_id')
    .eq('id', userId)
    .single();

  if (!userData?.stripe_customer_id) {
    return c.json(
      {
        request_id: requestId,
        error: 'No billing account. Subscribe to a plan first.',
        code: 'VALIDATION_ERROR',
      },
      400,
    );
  }

  // Determine return URL — validate against allowlist (open-redirect prevention)
  const allowedOrigins = parseAllowedOrigins(c.env);
  const candidateUrls = [
    c.req.query('return_url'),
    c.req.header('Origin'),
    c.req.header('Referer'),
  ].filter(Boolean) as string[];

  const returnUrl = candidateUrls.find((url) => isAllowedOrigin(url, allowedOrigins)) ?? '/';

  const stripe = createStripeClient(c.env);

  try {
    const { url } = await createPortalSession(userData.stripe_customer_id, returnUrl, stripe);
    return c.json({ request_id: requestId, url });
  } catch (error) {
    if (error instanceof StripeServiceError) {
      console.error('[billing] portal error', { requestId, message: error.message, code: error.code });
      return c.json(
        { request_id: requestId, error: 'Failed to create portal session', code: 'INTERNAL_ERROR' },
        500,
      );
    }
    throw error;
  }
});

// ---------------------------------------------------------------------------
// POST /billing/webhook — Stripe webhook handler (no JWT auth)
// ---------------------------------------------------------------------------

billingRoutes.post('/webhook', async (c) => {
  const stripe = createStripeClient(c.env);
  const signature = c.req.header('stripe-signature');

  if (!signature) {
    return c.json({ error: 'Missing stripe-signature header' }, 400);
  }

  // Read raw body for signature verification
  const rawBody = await c.req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      rawBody,
      signature,
      c.env.STRIPE_WEBHOOK_SECRET.trim(),
      undefined,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch (error) {
    console.error('[webhook] Signature verification failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return c.json({ error: 'Invalid signature' }, 400);
  }

  const supabase = createSupabaseAdminClient(c.env);

  try {
    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session, supabase);
        break;

      case 'customer.subscription.created':
      case 'customer.subscription.updated':
        await handleSubscriptionCreatedOrUpdated(event.data.object as Stripe.Subscription, supabase);
        break;

      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription, supabase);
        break;

      case 'invoice.created':
        await handleInvoiceCreated(event.data.object as Stripe.Invoice, supabase, stripe);
        break;

      case 'invoice.paid':
        await handleInvoicePaid(event.data.object as Stripe.Invoice, supabase);
        break;

      case 'invoice.payment_failed':
        await handleInvoicePaymentFailed(event.data.object as Stripe.Invoice, supabase);
        break;

      default:
        // Unhandled event type — acknowledge receipt
        console.warn(`[webhook] Unhandled event type: ${event.type}`);
    }
  } catch (error) {
    console.error('[webhook] Handler error', {
      eventType: event.type,
      eventId: event.id,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return c.json({ error: 'Webhook handler failed' }, 500);
  }

  return c.json({ received: true });
});
