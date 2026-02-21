-- Rename subscription tiers: pro → plus, power → pro
-- Order matters: rename 'pro' first to avoid collision with 'power' → 'pro'
UPDATE public.users SET subscription_tier = 'plus' WHERE subscription_tier = 'pro';
UPDATE public.users SET subscription_tier = 'pro' WHERE subscription_tier = 'power';
