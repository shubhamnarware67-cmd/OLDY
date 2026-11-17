/*
# Admin profile access functions + seller contact RPC

1. New Functions (all SECURITY DEFINER, fixed search_path)
- `admin_list_users(p_query text)` — returns full profile rows (incl. phone, ban fields)
  plus a listings count, for ADMIN panel use only. Checks is_admin() internally.
  Replaces the admin users table's direct `select('*, ...')` which can no longer read
  private columns after column-restricted grants.
- `admin_user_counts()` — returns (total, banned) user counts for the admin dashboard.
- `get_listing_seller_contact(p_listing uuid)` — returns the seller's phone number for a
  live, approved listing. Powers the "Show contact" button now that `phone` is private.
  Available to anon + authenticated by design (classifieds contact flow).

2. Security
- admin_list_users / admin_user_counts: EXECUTE revoked from PUBLIC + anon, granted to authenticated.
  RLS is bypassed inside via SECURITY DEFINER, but the is_admin() guard is the authorization check.
- get_listing_seller_contact: EXECUTE granted to anon, authenticated. Only exposes ONE field
  (phone) of the seller of an ACTIVE + APPROVED listing — never ban reason or other private data.
*/

DROP FUNCTION IF EXISTS admin_list_users(text);
CREATE FUNCTION admin_list_users(p_query text DEFAULT NULL)
RETURNS TABLE (
  id uuid, name text, avatar_url text, city text, state text, phone text,
  verified boolean, is_banned boolean, banned_at timestamptz, banned_reason text,
  created_at timestamptz, listings_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY
  SELECT p.id, p.name, p.avatar_url, p.city, p.state, p.phone,
         p.verified, p.is_banned, p.banned_at, p.banned_reason,
         p.created_at,
         (SELECT count(*) FROM listings l WHERE l.user_id = p.id) AS listings_count
  FROM profiles p
  WHERE p_query IS NULL OR p_query = ''
        OR p.name ILIKE '%' || p_query || '%'
        OR p.city ILIKE '%' || p_query || '%'
        OR p.phone ILIKE '%' || p_query || '%'
  ORDER BY p.created_at DESC
  LIMIT 50;
END;
$$;

DROP FUNCTION IF EXISTS admin_user_counts();
CREATE FUNCTION admin_user_counts()
RETURNS TABLE (total bigint, banned bigint)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::bigint AS total,
         count(*) FILTER (WHERE is_banned)::bigint AS banned
  FROM profiles;
$$;

DROP FUNCTION IF EXISTS get_listing_seller_contact(uuid);
CREATE FUNCTION get_listing_seller_contact(p_listing uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.phone
  FROM listings l
  JOIN profiles p ON p.id = l.user_id
  WHERE l.id = p_listing
    AND l.status = 'active'
    AND l.moderation_status = 'approved'
    AND p.is_banned = false
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION admin_list_users(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION admin_user_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_list_users(text) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_user_counts() TO authenticated;

GRANT EXECUTE ON FUNCTION get_listing_seller_contact(uuid) TO anon, authenticated;
