/*
# Orders table + simulated checkout functions (boosted listings / featured ads)

1. New Tables
- `orders`: one row per purchase attempt.
  - `id` uuid PK, `user_id` uuid (buyer, defaults to auth.uid()), `listing_id` uuid FK listings,
  - `product` text: 'featured_1d' | 'featured_7d' | 'featured_30d' (the purchased plan),
  - `amount` integer: price in rupees, computed SERVER-SIDE (never trusted from client),
  - `status` text: 'pending' | 'paid' | 'failed' | 'cancelled',
  - `provider` text default 'simulated' (will become 'stripe' when live keys arrive),
  - `provider_ref` text (future Stripe payment intent id), `paid_at` timestamptz, timestamps.

2. New Functions (SECURITY DEFINER, fixed search_path)
- `create_boost_order(p_listing uuid, p_product text)` — validates the plan against a
  server-side price table, verifies the caller owns the listing (active, approved),
  cancels any stale pending order for that listing+product, and returns the new
  pending order's id. Amount is derived from the plan name inside the function.
- `complete_simulated_order(p_order uuid)` — TEST-ONLY payment completion: marks the
  order paid and activates the benefit (sets is_featured + featured_until). When real
  Stripe keys arrive this function will be replaced by webhook-driven activation.
- `cancel_order(p_order uuid)` — owner cancels a pending order.

3. Security
- RLS enabled on orders. Policies: owner-only SELECT and INSERT (user_id = auth.uid(),
  DEFAULT auth.uid()); no client UPDATE or DELETE (paid status changes only via the
  SECURITY DEFINER functions). Admin read via is_admin().
- EXECUTE on the three functions granted to authenticated only (revoked from PUBLIC/anon).
- No real money is involved: 'simulated' provider, clearly labeled in the UI.
*/

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  product text NOT NULL,
  amount integer NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled')),
  provider text NOT NULL DEFAULT 'simulated',
  provider_ref text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_listing_idx ON orders (listing_id);

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON orders TO authenticated;
GRANT SELECT ON orders TO service_role;

DROP POLICY IF EXISTS "orders_select_own" ON orders;
CREATE POLICY "orders_select_own" ON orders FOR SELECT
TO authenticated USING (auth.uid() = user_id OR is_admin());

DROP POLICY IF EXISTS "orders_insert_own" ON orders;
CREATE POLICY "orders_insert_own" ON orders FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP FUNCTION IF EXISTS create_boost_order(uuid, text);
CREATE FUNCTION create_boost_order(p_listing uuid, p_product text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_amount integer;
  v_order uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM listings
    WHERE id = p_listing AND user_id = v_user
      AND status = 'active' AND moderation_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Listing not eligible for boost';
  END IF;

  v_amount := CASE p_product
    WHEN 'featured_1d' THEN 49
    WHEN 'featured_7d' THEN 99
    WHEN 'featured_30d' THEN 299
    ELSE NULL
  END;

  IF v_amount IS NULL THEN
    RAISE EXCEPTION 'Unknown product';
  END IF;

  UPDATE orders SET status = 'cancelled'
  WHERE user_id = v_user AND listing_id = p_listing AND product = p_product AND status = 'pending';

  INSERT INTO orders (user_id, listing_id, product, amount)
  VALUES (v_user, p_listing, p_product, v_amount)
  RETURNING id INTO v_order;

  RETURN v_order;
END;
$$;

DROP FUNCTION IF EXISTS complete_simulated_order(uuid);
CREATE FUNCTION complete_simulated_order(p_order uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order orders%ROWTYPE;
  v_days integer;
BEGIN
  SELECT * INTO v_order FROM orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF v_order.user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'Order is not pending';
  END IF;

  v_days := CASE v_order.product
    WHEN 'featured_1d' THEN 1
    WHEN 'featured_7d' THEN 7
    WHEN 'featured_30d' THEN 30
    ELSE NULL
  END;
  IF v_days IS NULL THEN
    RAISE EXCEPTION 'Unknown product';
  END IF;

  UPDATE orders
  SET status = 'paid', paid_at = now(), provider_ref = 'sim_' || gen_random_uuid()::text
  WHERE id = p_order;

  UPDATE listings
  SET is_featured = true,
      featured_until = GREATEST(coalesce(featured_until, now()), now() + (v_days || ' days')::interval)
  WHERE id = v_order.listing_id AND user_id = auth.uid();
END;
$$;

DROP FUNCTION IF EXISTS cancel_order(uuid);
CREATE FUNCTION cancel_order(p_order uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE orders SET status = 'cancelled'
  WHERE id = p_order AND user_id = auth.uid() AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found or not pending';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_boost_order(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION complete_simulated_order(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION cancel_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_boost_order(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION complete_simulated_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION cancel_order(uuid) TO authenticated;
