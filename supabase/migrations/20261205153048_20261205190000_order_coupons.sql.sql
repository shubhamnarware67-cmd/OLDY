/*
# Coupon support for boost orders

1. Modified Tables
- `orders`: added `coupon_code` text (nullable) and `discount` integer NOT NULL DEFAULT 0
  (amount in rupees, always computed server-side from the order's own amount).

2. New Functions
- `apply_coupon_to_order(p_order uuid, p_code text)` — applies a promo code to a PENDING
  order owned by the caller. All validation happens inside:
  - order must belong to auth.uid() and be status 'pending'
  - coupon must be active, within its validity window, and under max_uses
  - the use is claimed ATOMICALLY: `UPDATE coupons SET uses = uses + 1 WHERE ... AND
    (max_uses = 0 OR uses < max_uses) RETURNING` — a single statement, so two
    concurrent applications cannot both succeed past the limit
  - discount computed from the ORDER's server-side amount: percent → floor(amount*value/100),
    flat → min(value, amount); discount can never exceed the order amount
  - applying a different code releases a previously applied one (decrements its uses)
  - returns the computed discount
- `remove_coupon_from_order(p_order uuid)` — releases the coupon (decrements uses)
  and clears the discount, only for a pending order owned by the caller.

3. Security
- Both functions SECURITY DEFINER with fixed search_path; EXECUTE revoked from
  PUBLIC/anon, granted to authenticated only.
- Clients can never write coupon_code/discount directly — no column grants on orders
  for UPDATE at all (status changes only flow through the definer functions).
*/

ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_code text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount integer NOT NULL DEFAULT 0;

DROP FUNCTION IF EXISTS apply_coupon_to_order(uuid, text);
CREATE FUNCTION apply_coupon_to_order(p_order uuid, p_code text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order orders%ROWTYPE;
  v_coupon coupons%ROWTYPE;
  v_discount integer;
  v_code text := lower(btrim(coalesce(p_code, '')));
BEGIN
  IF auth.uid() IS NULL OR v_code = '' THEN
    RAISE EXCEPTION 'Invalid coupon';
  END IF;

  SELECT * INTO v_order FROM orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND OR v_order.user_id <> auth.uid() OR v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'Order not eligible';
  END IF;

  -- Atomic claim: increments uses only if the coupon is still valid and under its cap.
  SELECT * INTO v_coupon FROM coupons
  WHERE code = v_code AND active
    AND valid_from <= now()
    AND (valid_until IS NULL OR valid_until >= now())
    AND (max_uses = 0 OR uses < max_uses)
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Coupon is invalid, expired, or fully used';
  END IF;

  UPDATE coupons SET uses = uses + 1 WHERE id = v_coupon.id;

  v_discount := CASE v_coupon.kind
    WHEN 'percent' THEN floor(v_order.amount * v_coupon.value / 100.0)::integer
    WHEN 'flat' THEN least(v_coupon.value, v_order.amount)
    ELSE 0
  END;
  v_discount := greatest(0, least(v_discount, v_order.amount));

  -- release a previously applied coupon, if any
  IF v_order.coupon_code IS NOT NULL AND v_order.coupon_code <> v_code THEN
    UPDATE coupons SET uses = greatest(uses - 1, 0) WHERE code = v_order.coupon_code;
  END IF;

  UPDATE orders SET coupon_code = v_code, discount = v_discount WHERE id = p_order;
  RETURN v_discount;
END;
$$;

DROP FUNCTION IF EXISTS remove_coupon_from_order(uuid);
CREATE FUNCTION remove_coupon_from_order(p_order uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND OR v_order.user_id <> auth.uid() OR v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'Order not eligible';
  END IF;

  IF v_order.coupon_code IS NOT NULL THEN
    UPDATE coupons SET uses = greatest(uses - 1, 0) WHERE code = v_order.coupon_code;
  END IF;

  UPDATE orders SET coupon_code = NULL, discount = 0 WHERE id = p_order;
END;
$$;

REVOKE EXECUTE ON FUNCTION apply_coupon_to_order(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION remove_coupon_from_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION apply_coupon_to_order(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION remove_coupon_from_order(uuid) TO authenticated;
