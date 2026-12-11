/*
# Profile stats RPC for owner-only seller analytics

1. New Functions
- `get_profile_stats(p_user uuid)` — returns active listings, sold listings, total views
  and favorites received for the given user. Only the logged-in owner of that user id
  can call it (p_user must equal auth.uid()); anything else raises 'Not authorized'.
  SECURITY DEFINER + fixed search_path because it aggregates across listings and
  favorites which the caller cannot otherwise aggregate in one query.

2. Security
- EXECUTE revoked from PUBLIC + anon, granted to authenticated only.
*/

DROP FUNCTION IF EXISTS get_profile_stats(uuid);
CREATE FUNCTION get_profile_stats(p_user uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_active bigint;
  v_sold bigint;
  v_views bigint;
  v_favs bigint;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT count(*) FILTER (WHERE status = 'active' AND moderation_status = 'approved'),
         count(*) FILTER (WHERE status = 'sold'),
         coalesce(sum(views) FILTER (WHERE status IN ('active', 'sold')), 0)
    INTO v_active, v_sold, v_views
  FROM listings WHERE user_id = p_user;

  SELECT count(*) INTO v_favs
  FROM favorites f
  JOIN listings l ON l.id = f.listing_id
  WHERE l.user_id = p_user;

  RETURN jsonb_build_object(
    'active', v_active,
    'sold', v_sold,
    'views', v_views,
    'fav_received', v_favs
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION get_profile_stats(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_profile_stats(uuid) TO authenticated;
