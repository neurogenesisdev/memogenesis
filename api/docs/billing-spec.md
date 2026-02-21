# Phase 5b: Billing Implementation Spec

## Architecture Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Pricing model | Free tier + subscription tiers + overage | Predictable revenue, standard SaaS model |
| Enforcement | Cached subscription state in `users` table | Sub-second usage checks; no Stripe API call per request |
| State sync | Stripe webhooks → Supabase | Single source of truth is Stripe; DB is a read cache |
| UI | None (Phase 5b is API-only) | Web app (future) will be the billing UI |
| Webhook security | `stripe-event-verify` signature check | Prevents spoofing; idempotent handler design |

## Subscription Tiers

| Tier | Slug | Price | Cards/month | Overage | Stripe Product |
|------|------|-------|-------------|---------|----------------|
| Free | `free` | €0 | 50 | Blocked (upgrade required) | — |
| Plus | `plus` | €9/month | 500 | €0.02/card | `prod_plus` |
| Pro | `pro` | €29/month | 2,000 | €0.02/card | `prod_pro` |

- All tiers include generation, enhancement, TTS, and image features
- Card count = generation actions only (enhancement, TTS, image don't count toward limit)
- Overage is billed at period end via Stripe usage records
- Annual billing (20% discount) is a future consideration — not in scope

## Database Changes

### `users` table — add columns

```sql
ALTER TABLE users ADD COLUMN subscription_tier text NOT NULL DEFAULT 'free';
ALTER TABLE users ADD COLUMN subscription_status text NOT NULL DEFAULT 'active';
ALTER TABLE users ADD COLUMN stripe_subscription_id text;
ALTER TABLE users ADD COLUMN stripe_price_id text;
ALTER TABLE users ADD COLUMN subscription_period_start timestamptz;
ALTER TABLE users ADD COLUMN subscription_period_end timestamptz;
ALTER TABLE users ADD COLUMN cards_limit_monthly integer NOT NULL DEFAULT 50;
ALTER TABLE users ADD COLUMN overage_rate_cents integer NOT NULL DEFAULT 0;
```

| Column | Type | Purpose |
|--------|------|---------|
| `subscription_tier` | `text` | `'free'`, `'plus'`, `'pro'` — drives UI and API behavior |
| `subscription_status` | `text` | `'active'`, `'past_due'`, `'canceled'`, `'unpaid'` — mirrors Stripe |
| `stripe_subscription_id` | `text` | Stripe `sub_xxx` ID for API calls |
| `stripe_price_id` | `text` | Stripe `price_xxx` for the base subscription |
| `subscription_period_start` | `timestamptz` | Current billing period start (from Stripe) |
| `subscription_period_end` | `timestamptz` | Current billing period end — used for usage window |
| `cards_limit_monthly` | `integer` | Cards included in tier (50/500/2000) |
| `overage_rate_cents` | `integer` | Per-card overage cost in cents (0/2/1.5→2) |

### RLS policy update

```sql
-- Users can read their own subscription data
-- Only service_role can UPDATE subscription fields (webhook handler)
CREATE POLICY "users_read_own" ON users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "users_update_subscription" ON users FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    -- Users can only update non-subscription fields
    subscription_tier = OLD.subscription_tier AND
    subscription_status = OLD.subscription_status AND
    stripe_subscription_id = OLD.stripe_subscription_id
  );
```

The webhook handler uses `SUPABASE_SERVICE_ROLE_KEY` which bypasses RLS entirely. This is the only path to modify subscription fields.

### `usage_records` table — add index

```sql
CREATE INDEX idx_usage_records_billing
  ON usage_records (user_id, action_type, created_at)
  WHERE action_type = 'generate';
```

This index accelerates the usage check query (which filters by user_id + action_type + date range).

## Updated Usage Flow

### Current (free tier only)

```
Request → check usage_records count → allow/deny → process → record usage
```

### New (subscription-aware)

```
Request
  → read users.{subscription_tier, subscription_status, cards_limit_monthly, subscription_period_start}
  → if status != 'active' AND status != 'past_due': deny (402, reason: 'subscription_inactive')
  → count usage_records WHERE created_at >= period_start AND action_type = 'generate'
  → if count < cards_limit_monthly: allow (within included quota)
  → if tier == 'free': deny (402, reason: 'limit_reached' — upgrade required)
  → if tier == 'plus'|'pro': allow (overage — record for billing)
  → process
  → record usage (with is_overage flag)
```

The key optimization: **one DB read** (`users` row) gives subscription state. The usage count query is the same as today but uses `subscription_period_start` instead of calendar month start.

### `services/usage.ts` changes

```typescript
export interface UsageStatus {
  tier: 'free' | 'plus' | 'pro';
  status: 'active' | 'past_due' | 'canceled' | 'unpaid';
  cardsUsedThisPeriod: number;
  cardsLimit: number;
  cardsRemaining: number;        // limit - used (can be 0)
  overageAllowed: boolean;       // true for plus/pro
  overageRateCents: number;
  periodStart: Date;
  periodEnd: Date | null;
}

export interface CanGenerateResult {
  allowed: boolean;
  reason?: 'limit_reached' | 'subscription_inactive';
  isOverage?: boolean;           // true if this generation exceeds included quota
  cardsRemaining?: number;
}
```

## API Endpoints

### `GET /usage/current`

Returns current billing period usage. No Stripe API call — reads from DB only.

```typescript
// Response (200)
{
  request_id: string;
  tier: 'free' | 'plus' | 'pro';
  status: 'active' | 'past_due' | 'canceled' | 'unpaid';
  period: {
    start: string;           // ISO8601
    end: string | null;      // null for free tier
  };
  usage: {
    cards_generated: number;
    cards_limit: number;
    cards_remaining: number; // max(0, limit - generated)
    overage_cards: number;   // cards beyond limit (plus/pro only)
    overage_cost_cents: number;
  };
  actions: {
    generate: number;
    enhance: number;
    tts: number;
    image: number;
  };
}
```

### `GET /billing/portal`

Creates a Stripe Customer Portal session and returns the URL. The web app redirects the user to this URL for subscription management (upgrade, downgrade, cancel, update payment method).

```typescript
// Response (200)
{
  request_id: string;
  url: string;               // Stripe Customer Portal URL
}

// Response (400) — free tier user with no Stripe customer
{
  request_id: string;
  error: "No billing account. Subscribe to a plan first.";
  code: "VALIDATION_ERROR";
}
```

### `POST /billing/checkout`

Creates a Stripe Checkout session for new subscriptions. Web app redirects user to this URL.

```typescript
// Request
{
  tier: 'plus' | 'pro';
  success_url: string;       // Web app URL to redirect after success
  cancel_url: string;        // Web app URL to redirect on cancel
}

// Response (200)
{
  request_id: string;
  url: string;               // Stripe Checkout URL
}
```

### `POST /billing/webhook`

Stripe webhook handler. **Not authenticated via JWT** — uses Stripe signature verification instead.

```
POST /billing/webhook
Headers: stripe-signature: t=...,v1=...
Body: raw event JSON
```

## Stripe Setup (Manual, One-Time)

These are done in the Stripe Dashboard or CLI, not by Claude Code:

1. **Create Products**: `Memogenesis Plus`, `Memogenesis Pro`
2. **Create Prices**: €9/month (Plus), €29/month (Pro)
3. **Create Metered Price**: Per-card overage price for each product
4. **Configure Customer Portal**: Allow cancel, upgrade/downgrade, payment method changes
5. **Create Webhook Endpoint**: Point to `https://api.flashcard-tools.com/billing/webhook`
6. **Subscribe to events**: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `invoice.created`

## Webhook Handler Design

### Events to Handle

| Event | Action |
|-------|--------|
| `checkout.session.completed` | Create/update Stripe customer ID on user, set tier |
| `customer.subscription.created` | Set tier, status, period dates, limits |
| `customer.subscription.updated` | Update tier (upgrade/downgrade), status, period dates |
| `customer.subscription.deleted` | Reset to free tier |
| `invoice.created` | Report overage via Billing Meters API |
| `invoice.paid` | Confirm status = active, update period dates |
| `invoice.payment_failed` | Set status = past_due |

### Idempotency

Every webhook handler must be idempotent. Stripe retries failed webhooks up to 3 days.

The handler is purely declarative — it always sets the user's state to match the Stripe subscription state. If the same event arrives twice, the second write is a no-op because it sets the same values.

```typescript
// Pseudocode for subscription.updated handler
const subscription = event.data.object;
const userId = subscription.metadata.user_id;  // Set during checkout

await supabase.from('users').update({
  subscription_tier: tierFromPriceId(subscription.items.data[0].price.id),
  subscription_status: subscription.status,
  stripe_subscription_id: subscription.id,
  stripe_price_id: subscription.items.data[0].price.id,
  subscription_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
  subscription_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
  cards_limit_monthly: limitForTier(tier),
  overage_rate_cents: overageForTier(tier),
}).eq('id', userId);
```

### Overage Reporting

At the end of each billing period (triggered by `invoice.created`), report overage usage to Stripe via the **Billing Meters API** (`stripe.billing.meterEvents.create()`):

```typescript
// Count cards generated beyond the included limit
const overageCards = Math.max(0, totalCardsGenerated - cardsLimit);
if (overageCards > 0) {
  await stripe.billing.meterEvents.create({
    event_name: METER_EVENT_NAME,
    payload: {
      stripe_customer_id: customerId,
      value: String(overageCards),
    },
    identifier: `overage_${subscriptionId}_${invoiceId}`,  // 24h idempotency
  });
}
```

**Note**: Stripe v20 (`2026-01-28.clover`) replaced `subscriptionItems.createUsageRecord()` with the Billing Meters API. The `identifier` field provides built-in 24-hour uniqueness — no manual deduplication needed.

Stripe creates the invoice ~1 hour before charging, giving time to report usage. The handler is **non-throwing**: Stripe API errors are logged but not rethrown, preventing retry-induced duplicate meter events.

**Prerequisites** (manual, one-time in Stripe Dashboard):
1. Create a Billing Meter with event name matching `METER_EVENT_NAME`
2. Create metered prices per tier (referenced in `OVERAGE_PRICE_IDS`)
3. Both metered prices attached to checkout as second line items

## Environment Variables

Add to `wrangler.jsonc` secrets:

| Variable | Purpose |
|----------|---------|
| `STRIPE_SECRET_KEY` | Stripe API calls |
| `STRIPE_WEBHOOK_SECRET` | Webhook signature verification |

Add to `Env` type:

```typescript
STRIPE_SECRET_KEY: string;
STRIPE_WEBHOOK_SECRET: string;
```

## New Files

```
src/
├── routes/
│   ├── billing.ts              # /billing/portal, /billing/checkout, /billing/webhook
│   └── usage.ts                # /usage/current
├── services/
│   ├── stripe.ts               # Stripe client, checkout/portal session creation
│   └── billing.ts              # Webhook event handlers, tier mapping
├── lib/
│   └── validation/
│       └── billing.ts          # Zod schemas for checkout request, webhook events
```

## Modified Files

```
src/types/index.ts              # Add STRIPE_* to Env, add SubscriptionTier type
src/types/database.ts           # Add subscription columns to users type
src/services/usage.ts           # Subscription-aware usage checks
src/index.ts                    # Mount billing + usage routes
```

## Implementation Order (Claude Code Sessions)

### Session 1: Database + Types + Usage Service

1. SQL migration for `users` table columns + index
2. Update `database.ts` types
3. Update `Env` type with Stripe vars
4. Add `SubscriptionTier` type
5. Rewrite `services/usage.ts` for subscription-aware checks
6. Update generate route to use new usage flow
7. Tests: all existing tests pass + new subscription-aware usage tests
8. `npm run typecheck && npm run test`

### Session 2: Stripe Service + Billing Routes

1. Create `services/stripe.ts` (Stripe client wrapper)
2. Create `services/billing.ts` (webhook handlers)
3. Create `lib/validation/billing.ts` (Zod schemas)
4. Create `routes/billing.ts` (checkout, portal, webhook)
5. Create `routes/usage.ts` (/usage/current)
6. Mount in `index.ts`
7. Tests: webhook handler unit tests, route integration tests
8. `npm run typecheck && npm run test`

### Session 3: Overage Reporting + Polish

1. Overage usage record reporting (invoice.created handler)
2. Tier mapping helpers (price ID → tier, tier → limits)
3. Edge cases: downgrade mid-period, cancel mid-period, past_due behavior
4. Integration test for full checkout → webhook → usage → overage flow
5. Documentation updates
6. `npm run typecheck && npm run test`

## Stripe SDK Note

The `stripe` npm package is ~500KB. For Cloudflare Workers, use `stripe` with the fetch API adapter:

```typescript
import Stripe from 'stripe';

const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  apiVersion: '2024-12-18.acacia',
  httpClient: Stripe.createFetchHttpClient(),  // Workers-compatible
});
```

Verify this works in the Workers runtime before building on it. If the full SDK is too heavy, fall back to raw `fetch()` calls to the Stripe API (the API is simple enough that a thin wrapper works).

## Testing Strategy

| Layer | What | How |
|-------|------|-----|
| Unit | Tier mapping, usage calculation, webhook parsing | Vitest, mock Supabase |
| Unit | Webhook signature verification | Vitest, mock crypto |
| Integration | Billing routes (checkout, portal, webhook) | Vitest, mock Stripe SDK |
| Integration | Usage route with subscription tiers | Vitest, mock Supabase |
| Manual | Full Stripe Checkout flow | Stripe test mode + staging deploy |
| Manual | Webhook delivery | Stripe CLI `stripe listen --forward-to` |

## Open Questions for Web App Phase

These don't need answers now — they're deferred to the web app PRD:

- Pricing page design (comparison table, FAQ)
- Checkout flow UX (inline vs redirect to Stripe)
- Upgrade/downgrade confirmation UX
- Usage dashboard design (charts, projections)
- Email notifications for approaching limits
- Trial period (7-day free Pro trial?)
