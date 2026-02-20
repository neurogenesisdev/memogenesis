-- Phase 7: Add subscription billing columns to users table
-- These columns cache Stripe subscription state for sub-second usage checks.
-- Stripe webhooks are the only write path for subscription fields.

-- Subscription tier and status (defaults ensure backward compat with existing free users)
ALTER TABLE public.users ADD COLUMN subscription_tier text NOT NULL DEFAULT 'free';
ALTER TABLE public.users ADD COLUMN subscription_status text NOT NULL DEFAULT 'active';

-- Stripe identifiers (null until user subscribes)
ALTER TABLE public.users ADD COLUMN stripe_subscription_id text;
ALTER TABLE public.users ADD COLUMN stripe_price_id text;

-- Billing period window (null for free tier — falls back to calendar month)
ALTER TABLE public.users ADD COLUMN subscription_period_start timestamptz;
ALTER TABLE public.users ADD COLUMN subscription_period_end timestamptz;

-- Tier-specific limits (defaults match free tier)
ALTER TABLE public.users ADD COLUMN cards_limit_monthly integer NOT NULL DEFAULT 50;
ALTER TABLE public.users ADD COLUMN overage_rate_cents integer NOT NULL DEFAULT 0;

-- Index for the usage count query: WHERE user_id = ? AND action_type = 'generate' AND created_at >= ?
CREATE INDEX idx_usage_records_billing
  ON public.usage_records (user_id, action_type, created_at)
  WHERE action_type = 'generate';

-- Expand product_source to include web_app
ALTER TABLE public.usage_records DROP CONSTRAINT usage_records_product_source_check;
ALTER TABLE public.usage_records ADD CONSTRAINT usage_records_product_source_check
  CHECK (product_source IN ('anki_addon', 'browser_extension', 'android_app', 'api', 'web_app'));
