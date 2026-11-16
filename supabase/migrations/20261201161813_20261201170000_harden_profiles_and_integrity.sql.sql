/*
# Harden profiles security, add marketplace integrity constraints

1. Modified Tables
- `profiles`: added `username` (unique, case-insensitive), `bio`, `country` (default 'India').
  Phone and verification/ban fields are NOT dropped (data safety) — access is restricted via grants instead.
2. Security (profiles)
- REVOKE all write and SELECT on `profiles` from anon/authenticated, then grant:
  - SELECT to anon+authenticated on PUBLIC columns only (name, avatar_url, city, state, country, username, bio, verified, created_at, id).
    `phone`, `is_banned`, `banned_at`, `banned_reason` are no longer readable by anyone via the Data API.
  - INSERT to authenticated on (id, name, city, state) — sign-up flow writes these only.
  - UPDATE to authenticated on user-editable columns only: (name, avatar_url, bio, city, state, country, phone, username).
    Privileged fields (verified, is_banned, banned_at, banned_reason) are NOT updatable by users.
- Row policies unchanged in behavior: read-public, write-own. Column grants are the new layer.
- Admin panel user management (verify/ban) moves to SECURITY DEFINER functions:
  - `admin_set_user_verification(p_user uuid, p_verified boolean)` — requires is_superadmin() or is_admin().
  - `admin_set_user_ban(p_user uuid, p_banned boolean, p_reason text)` — requires is_admin().
  Both fixed search_path, revoke anon execute, grant to authenticated.
3. Security (reviews)
- Prevent self-reviews at the database level and cap rating 1-5:
  - CHECK (rating BETWEEN 1 AND 5), CHECK (reviewer_id <> seller_id).
4. Security (offers)
- Offers amount must be positive:
  - CHECK (amount > 0).
5. Notes
- Existing data preserved. Constraints added via NOT VALID + VALIDATE to avoid failures on bad legacy rows;
  any legacy self-review rows would block validation, so validation errors surface explicitly.
- RLS remains enabled on all tables. No policies weakened.
*/

-- ===== profiles: new user-editable fields =====
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bio text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'India';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_username_unique'
  ) THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_username_unique UNIQUE (username);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_key ON profiles (lower(username))
  WHERE username IS NOT NULL;

-- ===== profiles: rebuild grants (column-restricted) =====
REVOKE ALL ON profiles FROM anon, authenticated;

GRANT SELECT (
  id, name, avatar_url, city, state, country, username, bio, verified, created_at
) ON profiles TO anon, authenticated;

GRANT INSERT (id, name, city, state) ON profiles TO authenticated;

GRANT UPDATE (name, avatar_url, bio, city, state, country, phone, username) ON profiles TO authenticated;

-- ===== privileged profile mutations =====
DROP FUNCTION IF EXISTS admin_set_user_verification(uuid, boolean);
CREATE FUNCTION admin_set_user_verification(p_user uuid, p_verified boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE profiles SET verified = p_verified WHERE id = p_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS admin_set_user_ban(uuid, boolean, text);
CREATE FUNCTION admin_set_user_ban(p_user uuid, p_banned boolean, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() then
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE profiles SET is_banned = p_banned, banned_at = CASE WHEN p_banned THEN now() ELSE NULL END,
    banned_reason = CASE WHEN p_banned THEN p_reason ELSE NULL END
  WHERE id = p_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  INSERT INTO audit_logs (actor_id, action, target_type, target_id, detail)
  VALUES (auth.uid(), CASE WHEN p_banned THEN 'user.ban' ELSE 'user.unban' END, 'user', p_user::text,
    jsonb_build_object('reason', p_reason));
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_set_user_verification(uuid, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION admin_set_user_ban(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_set_user_verification(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_set_user_ban(uuid, boolean, text) TO authenticated;

-- ===== reviews integrity =====
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_rating_range') THEN
    ALTER TABLE reviews ADD CONSTRAINT reviews_rating_range CHECK (rating BETWEEN 1 AND 5) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_no_self_review') THEN
    ALTER TABLE reviews ADD CONSTRAINT reviews_no_self_review CHECK (reviewer_id <> seller_id) NOT VALID;
  END IF;
  ALTER TABLE reviews VALIDATE CONSTRAINT reviews_rating_range;
  ALTER TABLE reviews VALIDATE CONSTRAINT reviews_no_self_review;
END $$;

-- ===== offers integrity =====
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'offers_amount_positive') THEN
    ALTER TABLE offers ADD CONSTRAINT offers_amount_positive CHECK (amount > 0) NOT VALID;
  END IF;
  ALTER TABLE offers VALIDATE CONSTRAINT offers_amount_positive;
END $$;
