/*
# OLDY marketplace expansion — chat, offers, reports, reviews, featured, admin

Adds chat, offers, reports, reviews, recently-viewed, admin tooling, featured
listings and moderation status. All RLS-protected with owner/participant checks.
Trigger guards stop non-admins from editing moderation/featured/ban columns.
Demo seller is promoted to superadmin so the panel is reachable.
*/

-- admins
CREATE TABLE IF NOT EXISTS admins (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('superadmin','admin','moderator')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE admins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admins_read_self_or_superadmin" ON admins;
CREATE POLICY "admins_read_self_or_superadmin"
  ON admins FOR SELECT TO authenticated
  USING (auth.uid() = id OR EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid() AND a.role = 'superadmin'));

-- profiles ban fields
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='is_banned') THEN
    ALTER TABLE profiles ADD COLUMN is_banned boolean NOT NULL DEFAULT false;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='banned_at') THEN
    ALTER TABLE profiles ADD COLUMN banned_at timestamptz;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='banned_reason') THEN
    ALTER TABLE profiles ADD COLUMN banned_reason text;
  END IF;
END $$;

-- listings moderation + featured fields
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='listings' AND column_name='is_featured') THEN
    ALTER TABLE listings ADD COLUMN is_featured boolean NOT NULL DEFAULT false;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='listings' AND column_name='featured_until') THEN
    ALTER TABLE listings ADD COLUMN featured_until timestamptz;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='listings' AND column_name='moderation_status') THEN
    ALTER TABLE listings ADD COLUMN moderation_status text NOT NULL DEFAULT 'approved';
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='listings' AND column_name='moderation_note') THEN
    ALTER TABLE listings ADD COLUMN moderation_note text;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='listings' AND column_name='rejected_reason') THEN
    ALTER TABLE listings ADD COLUMN rejected_reason text;
  END IF;
END $$;

-- listings read: public sees active + approved; owner sees own; admin sees all
DROP POLICY IF EXISTS "listings_read_active" ON listings;
CREATE POLICY "listings_read_active"
  ON listings FOR SELECT TO anon, authenticated
  USING (
    (status = 'active' AND moderation_status = 'approved')
    OR user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid())
  );

-- admin can update listings (moderation/featured)
DROP POLICY IF EXISTS "listings_update_admin" ON listings;
CREATE POLICY "listings_update_admin"
  ON listings FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

-- conversations
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, buyer_id)
);
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "conversations_read_participants" ON conversations;
CREATE POLICY "conversations_read_participants"
  ON conversations FOR SELECT TO authenticated
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

DROP POLICY IF EXISTS "conversations_insert_buyer" ON conversations;
CREATE POLICY "conversations_insert_buyer"
  ON conversations FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = buyer_id);

DROP POLICY IF EXISTS "conversations_update_participants" ON conversations;
CREATE POLICY "conversations_update_participants"
  ON conversations FOR UPDATE TO authenticated
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id)
  WITH CHECK (auth.uid() = buyer_id OR auth.uid() = seller_id);

CREATE INDEX IF NOT EXISTS conversations_buyer_idx ON conversations(buyer_id);
CREATE INDEX IF NOT EXISTS conversations_seller_idx ON conversations(seller_id);

-- messages
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "messages_read_participants" ON messages;
CREATE POLICY "messages_read_participants"
  ON messages FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM conversations c WHERE c.id = messages.conversation_id
            AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid()))
  );

DROP POLICY IF EXISTS "messages_insert_participant" ON messages;
CREATE POLICY "messages_insert_participant"
  ON messages FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id AND
    EXISTS (SELECT 1 FROM conversations c WHERE c.id = messages.conversation_id
            AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid()))
  );

DROP POLICY IF EXISTS "messages_update_participant" ON messages;
CREATE POLICY "messages_update_participant"
  ON messages FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM conversations c WHERE c.id = messages.conversation_id
            AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid()))
  );

CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages(conversation_id, created_at DESC);

-- offers
CREATE TABLE IF NOT EXISTS offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  amount integer NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','withdrawn','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);
ALTER TABLE offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "offers_read_owner_or_seller" ON offers;
CREATE POLICY "offers_read_owner_or_seller"
  ON offers FOR SELECT TO authenticated
  USING (
    auth.uid() = buyer_id
    OR EXISTS (SELECT 1 FROM listings l WHERE l.id = offers.listing_id AND l.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "offers_insert_buyer" ON offers;
CREATE POLICY "offers_insert_buyer"
  ON offers FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = buyer_id);

DROP POLICY IF EXISTS "offers_update_owner_or_seller" ON offers;
CREATE POLICY "offers_update_owner_or_seller"
  ON offers FOR UPDATE TO authenticated
  USING (
    auth.uid() = buyer_id
    OR EXISTS (SELECT 1 FROM listings l WHERE l.id = offers.listing_id AND l.user_id = auth.uid())
  )
  WITH CHECK (
    auth.uid() = buyer_id
    OR EXISTS (SELECT 1 FROM listings l WHERE l.id = offers.listing_id AND l.user_id = auth.uid())
  );

CREATE INDEX IF NOT EXISTS offers_listing_idx ON offers(listing_id);
CREATE INDEX IF NOT EXISTS offers_buyer_idx ON offers(buyer_id);

-- reports
CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  target_listing_id uuid REFERENCES listings(id) ON DELETE CASCADE,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL,
  detail text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolver_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CHECK (target_listing_id IS NOT NULL OR target_user_id IS NOT NULL)
);
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reports_read_reporter_or_admin" ON reports;
CREATE POLICY "reports_read_reporter_or_admin"
  ON reports FOR SELECT TO authenticated
  USING (
    auth.uid() = reporter_id
    OR EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid())
  );

DROP POLICY IF EXISTS "reports_insert_any_user" ON reports;
CREATE POLICY "reports_insert_any_user"
  ON reports FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "reports_update_admin" ON reports;
CREATE POLICY "reports_update_admin"
  ON reports FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

CREATE INDEX IF NOT EXISTS reports_status_idx ON reports(status, created_at DESC);

-- reviews
CREATE TABLE IF NOT EXISTS reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reviewer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reviewer_id, listing_id)
);
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reviews_read_public" ON reviews;
CREATE POLICY "reviews_read_public"
  ON reviews FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "reviews_insert_buyer" ON reviews;
CREATE POLICY "reviews_insert_buyer"
  ON reviews FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reviewer_id AND auth.uid() <> seller_id);

DROP POLICY IF EXISTS "reviews_delete_own" ON reviews;
CREATE POLICY "reviews_delete_own"
  ON reviews FOR DELETE TO authenticated
  USING (auth.uid() = reviewer_id);

CREATE INDEX IF NOT EXISTS reviews_seller_idx ON reviews(seller_id);

-- recently_viewed
CREATE TABLE IF NOT EXISTS recently_viewed (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);
ALTER TABLE recently_viewed ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "recently_viewed_read_own" ON recently_viewed;
CREATE POLICY "recently_viewed_read_own"
  ON recently_viewed FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "recently_viewed_upsert_own" ON recently_viewed;
CREATE POLICY "recently_viewed_upsert_own"
  ON recently_viewed FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "recently_viewed_update_own" ON recently_viewed;
CREATE POLICY "recently_viewed_update_own"
  ON recently_viewed FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "recently_viewed_delete_own" ON recently_viewed;
CREATE POLICY "recently_viewed_delete_own"
  ON recently_viewed FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Trigger: non-admins cannot change sensitive columns on listings
CREATE OR REPLACE FUNCTION guard_listing_sensitive_columns()
RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()) THEN
    RETURN NEW;
  END IF;
  IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status
     OR NEW.is_featured IS DISTINCT FROM OLD.is_featured
     OR NEW.featured_until IS DISTINCT FROM OLD.featured_until
     OR NEW.rejected_reason IS DISTINCT FROM OLD.rejected_reason
     OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note THEN
    RAISE EXCEPTION 'Not allowed to modify moderation or featured fields';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public;

DROP TRIGGER IF EXISTS listings_sensitive_guard ON listings;
CREATE TRIGGER listings_sensitive_guard
  BEFORE UPDATE ON listings
  FOR EACH ROW EXECUTE FUNCTION guard_listing_sensitive_columns();

-- Trigger: non-admins cannot change ban fields on profiles
CREATE OR REPLACE FUNCTION guard_profile_ban_column()
RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()) THEN
    RETURN NEW;
  END IF;
  IF NEW.is_banned IS DISTINCT FROM OLD.is_banned
     OR NEW.banned_at IS DISTINCT FROM OLD.banned_at
     OR NEW.banned_reason IS DISTINCT FROM OLD.banned_reason THEN
    RAISE EXCEPTION 'Not allowed to modify ban fields';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public;

DROP TRIGGER IF EXISTS profiles_ban_guard ON profiles;
CREATE TRIGGER profiles_ban_guard
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION guard_profile_ban_column();

-- Promote demo seller to superadmin so the admin panel is reachable
INSERT INTO admins (id, role) VALUES ('11111111-1111-1111-1111-111111111111', 'superadmin')
ON CONFLICT (id) DO NOTHING;
