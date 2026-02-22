-- Atomic usage check-and-reserve function.
-- Eliminates the TOCTOU race between canGenerateCards() and recordUsage()
-- by performing the check and reservation in a single transaction with
-- SELECT ... FOR UPDATE to serialize concurrent requests for the same user.

CREATE OR REPLACE FUNCTION public.check_and_reserve_usage(
  p_user_id UUID,
  p_requested_count INTEGER,
  p_product_source TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_tier TEXT;
  v_status TEXT;
  v_period_start TIMESTAMPTZ;
  v_cards_limit INTEGER;
  v_overage_rate INTEGER;
  v_cards_used INTEGER;
  v_cards_remaining INTEGER;
  v_is_overage BOOLEAN;
  v_reservation_id UUID;
BEGIN
  -- 1. Lock the user row to serialize concurrent requests
  SELECT
    subscription_tier,
    subscription_status,
    subscription_period_start,
    cards_limit_monthly,
    overage_rate_cents
  INTO
    v_tier,
    v_status,
    v_period_start,
    v_cards_limit,
    v_overage_rate
  FROM public.users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'user_not_found'
    );
  END IF;

  -- 2. Check subscription status
  IF v_status IN ('canceled', 'unpaid') THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'subscription_inactive',
      'cards_remaining', 0
    );
  END IF;

  -- 3. Determine billing period start (fall back to calendar month for free tier)
  IF v_period_start IS NULL THEN
    v_period_start := date_trunc('month', NOW() AT TIME ZONE 'UTC');
  END IF;

  -- 4. Count cards generated in current period
  SELECT COALESCE(SUM(card_count), 0)
  INTO v_cards_used
  FROM public.usage_records
  WHERE user_id = p_user_id
    AND action_type = 'generate'
    AND created_at >= v_period_start;

  v_cards_remaining := GREATEST(0, v_cards_limit - v_cards_used);

  -- 5. Apply business logic
  -- Under limit — always allowed
  IF v_cards_remaining > 0 AND p_requested_count <= v_cards_remaining THEN
    v_is_overage := false;
  -- At or over limit — depends on tier
  ELSIF v_tier IN ('plus', 'pro') THEN
    -- Paid tiers: allow overage
    v_is_overage := (v_cards_remaining = 0 OR p_requested_count > v_cards_remaining);
  ELSE
    -- Free tier: deny
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'limit_reached',
      'cards_remaining', v_cards_remaining
    );
  END IF;

  -- 6. Insert reservation record
  INSERT INTO public.usage_records (
    user_id,
    action_type,
    product_source,
    card_count,
    tokens_used,
    cost_cents
  ) VALUES (
    p_user_id,
    'generate',
    p_product_source,
    p_requested_count,
    0,  -- Updated by finalizeReservation after Claude returns
    0
  )
  RETURNING id INTO v_reservation_id;

  -- 7. Return result
  RETURN jsonb_build_object(
    'allowed', true,
    'is_overage', v_is_overage,
    'cards_remaining', GREATEST(0, v_cards_remaining - p_requested_count),
    'reservation_id', v_reservation_id
  );
END;
$$;

-- Grant execute to service role (used by backend Workers)
GRANT EXECUTE ON FUNCTION public.check_and_reserve_usage(UUID, INTEGER, TEXT) TO service_role;
