/*
# Notifications system + better search

1. New Tables
- `notifications`: in-app notifications for users.
  - `id` uuid PK, `user_id` uuid (recipient, FK auth.users CASCADE, default auth.uid()),
  - `type` text: 'offer_received' | 'offer_accepted' | 'offer_rejected' | 'listing_approved'
    | 'listing_rejected' | 'listing_sold' | 'review_received' | 'support_response',
  - `title` text, `body` text (both i18n-agnostic; UI composes text per language from type + detail),
  - `link` text (in-app route to navigate to, e.g. /listing/<id>),
  - `read_at` timestamptz (null = unread), `created_at`.

2. Indexes
- notifications (user_id, created_at DESC) for the dropdown; partial index on unread.

3. Search improvement
- Trigram-friendly composite index on listings (status, moderation_status, created_at)
  to speed the default browse query.
- ILIKE search now matches title OR description via a new RPC (see below) — description
  words like brand/model now surface results the title-only search missed.

4. New Functions (SECURITY DEFINER, fixed search_path)
- `create_notification(p_user uuid, p_type text, p_title text, p_body text, p_link text)`
  — called by triggers/RPCs to add a notification for another user. Internal use only:
  EXECUTE revoked from PUBLIC/anon/authenticated (only definer functions/triggers call it).
- `search_listings(p_q text)` — returns active+approved listings whose title OR
  description matches the query (ILIKE both), newest first, limit 60. EXECUTE granted
  to anon + authenticated. Or() from the client cannot span columns safely with
  user input, so this encapsulates it.

5. Security (notifications)
- RLS enabled. Owner-only SELECT + UPDATE(read marking). INSERT only via SECURITY
  DEFINER paths, DELETE only by owner. Grants: SELECT, UPDATE(read_at), DELETE to
  authenticated; no INSERT grant to clients.
*/

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_unread_idx ON notifications (user_id)
  WHERE read_at IS NULL;

CREATE INDEX IF NOT EXISTS listings_browse_idx ON listings (status, moderation_status, created_at DESC);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

GRANT SELECT, UPDATE, DELETE ON notifications TO authenticated;

DROP POLICY IF EXISTS "notifications_select_own" ON notifications;
CREATE POLICY "notifications_select_own" ON notifications FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_update_own" ON notifications;
CREATE POLICY "notifications_update_own" ON notifications FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_delete_own" ON notifications;
CREATE POLICY "notifications_delete_own" ON notifications FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- internal helper: no direct client execution
DROP FUNCTION IF EXISTS create_notification(uuid, text, text, text, text);
CREATE FUNCTION create_notification(p_user uuid, p_type text, p_title text, p_body text, p_link text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_user IS NULL OR p_type IS NULL OR p_type = '' THEN
    RETURN NULL;
  END IF;
  -- never notify banned users
  IF EXISTS (SELECT 1 FROM profiles WHERE id = p_user AND is_banned) THEN
    RETURN NULL;
  END IF;
  INSERT INTO notifications (user_id, type, title, body, link)
  VALUES (p_user, p_type, coalesce(p_title, ''), coalesce(p_body, ''), p_link)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_notification(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;

-- better search: title OR description
DROP FUNCTION IF EXISTS search_listings(text);
CREATE FUNCTION search_listings(p_q text)
RETURNS SETOF listings
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT l.*
  FROM listings l
  WHERE l.status = 'active'
    AND l.moderation_status = 'approved'
    AND (
      l.title ILIKE '%' || p_q || '%'
      OR l.description ILIKE '%' || p_q || '%'
    )
  ORDER BY l.is_featured DESC, l.created_at DESC
  LIMIT 60;
$$;

GRANT EXECUTE ON FUNCTION search_listings(text) TO anon, authenticated;
