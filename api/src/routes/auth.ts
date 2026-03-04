import { Hono } from 'hono';
import type { Env, Variables, ErrorCode } from '../types';
import {
  SignupRequestSchema,
  LoginRequestSchema,
  RefreshRequestSchema,
} from '../lib/validation/auth';
import { createSupabaseClient, createSupabaseAdminClient } from '../lib/supabase';
import { getUserUsageStatus } from '../services/usage';
import { auth } from '../middleware/auth';
import { ipRateLimit } from '../middleware/rateLimit';

const AUTH_RATE_LIMIT = { windowMs: 60_000, maxRequests: 5, handler: 'auth' };

export const authRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

/**
 * POST /auth/signup
 *
 * Create a new user account with email verification.
 */
authRoutes.post('/signup', ipRateLimit(AUTH_RATE_LIMIT), async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      { request_id: c.get('requestId'), error: 'Invalid JSON body', code: 'VALIDATION_ERROR' },
      400,
    );
  }
  const parsed = SignupRequestSchema.safeParse(body);

  if (!parsed.success) {
    return c.json(
      {
        request_id: c.get('requestId'),
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: { issues: parsed.error.issues },
      },
      400
    );
  }

  const { email, password } = parsed.data;
  const supabase = createSupabaseClient(c.env);

  const { data, error } = await supabase.auth.signUp({ email, password });

  if (error) {
    // Supabase returns this error when email confirmations are disabled
    // and the user already exists
    if (error.message.toLowerCase().includes('user already registered')) {
      return c.json(
        {
          request_id: c.get('requestId'),
          error: 'Email already registered',
          code: 'CONFLICT' satisfies ErrorCode,
        },
        409
      );
    }

    console.error(`[${c.get('requestId')}] Signup error:`, error.message);
    return c.json(
      {
        request_id: c.get('requestId'),
        error: 'Failed to create account',
        code: 'INTERNAL_ERROR',
      },
      500
    );
  }

  // Supabase returns user with empty identities array for duplicate email
  // (when email confirmations are enabled, to prevent email enumeration)
  if (data.user && data.user.identities?.length === 0) {
    return c.json(
      {
        request_id: c.get('requestId'),
        error: 'Email already registered',
        code: 'CONFLICT',
      },
      409
    );
  }

  // Email verification enabled: user exists but no session
  if (data.user && !data.session) {
    return c.json(
      {
        request_id: c.get('requestId'),
        message: 'Verification email sent. Please check your inbox.',
        user: {
          id: data.user.id,
          email: data.user.email,
        },
      },
      201
    );
  }

  // Email verification disabled: session available immediately
  if (data.user && data.session) {
    return c.json(
      {
        request_id: c.get('requestId'),
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_in: data.session.expires_in,
        user: {
          id: data.user.id,
          email: data.user.email,
        },
      },
      201
    );
  }

  // Fallback — should not be reachable
  return c.json(
    {
      request_id: c.get('requestId'),
      error: 'An unexpected error occurred',
      code: 'INTERNAL_ERROR',
    },
    500
  );
});

/**
 * POST /auth/login
 *
 * Authenticate user and return JWT tokens.
 */
authRoutes.post('/login', ipRateLimit(AUTH_RATE_LIMIT), async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      { request_id: c.get('requestId'), error: 'Invalid JSON body', code: 'VALIDATION_ERROR' },
      400,
    );
  }
  const parsed = LoginRequestSchema.safeParse(body);

  if (!parsed.success) {
    return c.json(
      {
        request_id: c.get('requestId'),
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: { issues: parsed.error.issues },
      },
      400
    );
  }

  const { email, password } = parsed.data;
  const supabase = createSupabaseClient(c.env);

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    // Detect unconfirmed email without leaking account existence
    if (error.message.toLowerCase().includes('email not confirmed')) {
      return c.json(
        {
          request_id: c.get('requestId'),
          error: 'Email not verified. Please check your inbox.',
          code: 'UNAUTHORIZED',
        },
        401
      );
    }

    // Generic auth failure — no email enumeration
    return c.json(
      {
        request_id: c.get('requestId'),
        error: 'Invalid email or password',
        code: 'UNAUTHORIZED',
      },
      401
    );
  }

  if (!data.session || !data.user) {
    return c.json(
      {
        request_id: c.get('requestId'),
        error: 'An unexpected error occurred',
        code: 'INTERNAL_ERROR',
      },
      500
    );
  }

  return c.json(
    {
      request_id: c.get('requestId'),
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      user: {
        id: data.user.id,
        email: data.user.email,
      },
    },
    200
  );
});

/**
 * POST /auth/refresh
 *
 * Refresh JWT tokens using a refresh token.
 * Does NOT require Authorization header — only the refresh_token body field.
 */
authRoutes.post('/refresh', ipRateLimit({ windowMs: 60_000, maxRequests: 10, handler: 'auth-refresh' }), async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      { request_id: c.get('requestId'), error: 'Invalid JSON body', code: 'VALIDATION_ERROR' },
      400,
    );
  }
  const parsed = RefreshRequestSchema.safeParse(body);

  if (!parsed.success) {
    return c.json(
      {
        request_id: c.get('requestId'),
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: { issues: parsed.error.issues },
      },
      400
    );
  }

  const { refresh_token } = parsed.data;
  const supabase = createSupabaseClient(c.env);

  const { data, error } = await supabase.auth.refreshSession({
    refresh_token,
  });

  if (error) {
    return c.json(
      {
        request_id: c.get('requestId'),
        error: 'Invalid or expired refresh token',
        code: 'UNAUTHORIZED',
      },
      401
    );
  }

  if (!data.session || !data.user) {
    return c.json(
      {
        request_id: c.get('requestId'),
        error: 'An unexpected error occurred',
        code: 'INTERNAL_ERROR',
      },
      500
    );
  }

  return c.json(
    {
      request_id: c.get('requestId'),
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      user: {
        id: data.user.id,
        email: data.user.email,
      },
    },
    200
  );
});

/**
 * GET /auth/me
 *
 * Returns the current authenticated user's profile.
 * Requires valid Bearer token.
 */
authRoutes.get('/me', auth(), async (c) => {
  const userId = c.get('userId')!;
  const response: Record<string, unknown> = {
    request_id: c.get('requestId'),
    user: {
      id: userId,
      email: c.get('userEmail'),
    },
  };

  // Best-effort: attach subscription + usage data (graceful degradation)
  try {
    const supabase = createSupabaseAdminClient(c.env);
    const usageStatus = await getUserUsageStatus(userId, supabase);
    response['subscription_tier'] = usageStatus.tier;
    response['subscription_status'] = usageStatus.status;
    response['cards_used'] = usageStatus.cardsUsedThisPeriod;
    response['cards_limit'] = usageStatus.cardsLimit;
  } catch {
    // Usage query failed — return basic user data without subscription info
  }

  return c.json(response);
});
