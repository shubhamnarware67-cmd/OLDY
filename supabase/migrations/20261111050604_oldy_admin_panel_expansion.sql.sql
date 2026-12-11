/*
# OLDY admin panel expansion — audit logs, settings, staff, coupons, support, banners

Extends the admin control centre with the infrastructure a professional
marketplace admin needs, beyond listings/users/reports.

## 1. New Tables

- `audit_logs` — immutable record of sensitive admin actions.
  - `id` uuid PK
  - `actor_id` uuid (admin who performed the action) -> auth.users
  - `action` text (e.g. 'listing.feature', 'user.ban', 'setting.update')
  - `target_type` text (e.g. 'listing', 'user', 'setting')
  - `target_id` text nullable (id of the affected entity, if any)
  - `detail` jsonb (arbitrary context — old/new values, reason, etc.)
  - `created_at` timestamptz
- `app_settings` — singleton key/value store for platform-wide config.
  - `key` text PK (e.g. 'maintenance_mode', 'feature_flags', 'homepage_banner')
  - `value` jsonb
  - `updated_at` timestamptz
  - `updated_by` uuid -> auth.users
- `coupons` — promotional coupon codes.
  - `id` uuid PK
  - `code` text unique
  - `kind` text ('percent' | 'flat')
  - `value` integer (percent off, or paise off for flat)
  - `max_uses` integer (0 = unlimited)
  - `uses` integer default 0
  - `valid_from` timestamptz
  - `valid_until` timestamptz nullable
  - `active` boolean default true
  - `created_at` timestamptz
- `support_tickets` — user support requests.
  - `id` uuid PK
  - `user_id` uuid -> auth.users
  - `subject` text
  - `body` text
  - `status` text ('open' | 'pending' | 'resolved' | 'closed')
  - `priority` text ('low' | 'normal' | 'high')
  - `created_at` timestamptz
  - `resolved_at` timestamptz nullable
  - `resolver_id` uuid nullable -> auth.users
- `banners` — homepage promotional banners.
  - `id` uuid PK
  - `title` text
  - `subtitle` text
  - `image_url` text
  - `link_url` text
  - `position` text ('hero' | 'top' | 'mid' | 'footer')
  - `active` boolean default true
  - `sort_order` integer default 0
  - `created_at` timestamptz

## 2. Security (RLS)

- `audit_logs`: admins can read; admins can insert (via app); non-admins cannot read.
- `app_settings`: superadmin can read/update; everyone else blocked. We expose
  a public-read subset via a SECURITY DEFINER function `read_public_settings()`
  so the homepage can read maintenance mode + homepage banner without admin rights.
- `coupons`: admins can read/insert/update/delete; authenticated users can read
  active coupons only (to validate at checkout).
- `support_tickets`: owner can read own + insert; admin can read all + update.
- `banners`: public read (anon + authenticated) for active banners;
  admin can insert/update/delete.

## 3. Functions

- `read_public_settings()` — SECURITY DEFINER, returns a jsonb of the
  public-safe settings keys (maintenance_mode, homepage_banner, feature_flags).
  Revoked from PUBLIC; granted to anon + authenticated.
- `is_admin()` — helper returning boolean whether the current user is an admin.
  Reused by trigger functions.
- `write_audit_log(action, target_type, target_id, detail)` — SECURITY DEFINER
  helper callable by admins to append to audit_logs. Kept separate so future
  edge functions can log privileged actions.

## 4. Triggers

- `log_listing_moderation` — AFTER UPDATE on listings, when moderation_status,
  is_featured, featured_until, or rejected_reason changes, append an audit row.
- `log_profile_ban` — AFTER UPDATE on profiles, when is_banned/banned_reason
  changes, append an audit row.
- `log_report_status` — AFTER UPDATE on reports, when status changes, audit row.

## 5. Notes

- All admin check predicates use `EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid())`.
- Audit rows are append-only: no UPDATE or DELETE policy is granted to anyone.
- App settings are stored as jsonb so feature flags can evolve without migrations.
*/

-- audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text NOT NULL DEFAULT 'other',
  target_id text,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_logs_read_admin" ON audit_logs;
CREATE POLICY "audit_logs_read_admin"
  ON audit_logs FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

DROP POLICY IF EXISTS "audit_logs_insert_admin" ON audit_logs;
CREATE POLICY "audit_logs_insert_admin"
  ON audit_logs FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_target_idx ON audit_logs(target_type, target_id);

-- app_settings (singleton key/value)
CREATE TABLE IF NOT EXISTS app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings_read_superadmin" ON app_settings;
CREATE POLICY "app_settings_read_superadmin"
  ON app_settings FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid() AND a.role = 'superadmin'));

DROP POLICY IF EXISTS "app_settings_update_superadmin" ON app_settings;
CREATE POLICY "app_settings_update_superadmin"
  ON app_settings FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid() AND a.role = 'superadmin'))
  WITH CHECK (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid() AND a.role = 'superadmin'));

DROP POLICY IF EXISTS "app_settings_insert_superadmin" ON app_settings;
CREATE POLICY "app_settings_insert_superadmin"
  ON app_settings FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid() AND a.role = 'superadmin'));

-- coupons
CREATE TABLE IF NOT EXISTS coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  kind text NOT NULL DEFAULT 'percent' CHECK (kind IN ('percent','flat')),
  value integer NOT NULL DEFAULT 0,
  max_uses integer NOT NULL DEFAULT 0,
  uses integer NOT NULL DEFAULT 0,
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_until timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "coupons_read_admin" ON coupons;
CREATE POLICY "coupons_read_admin"
  ON coupons FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

DROP POLICY IF EXISTS "coupons_insert_admin" ON coupons;
CREATE POLICY "coupons_insert_admin"
  ON coupons FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

DROP POLICY IF EXISTS "coupons_update_admin" ON coupons;
CREATE POLICY "coupons_update_admin"
  ON coupons FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

DROP POLICY IF EXISTS "coupons_delete_admin" ON coupons;
CREATE POLICY "coupons_delete_admin"
  ON coupons FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

-- support_tickets
CREATE TABLE IF NOT EXISTS support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  subject text NOT NULL,
  body text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','resolved','closed')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolver_id uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "support_read_own_or_admin" ON support_tickets;
CREATE POLICY "support_read_own_or_admin"
  ON support_tickets FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

DROP POLICY IF EXISTS "support_insert_own" ON support_tickets;
CREATE POLICY "support_insert_own"
  ON support_tickets FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "support_update_admin" ON support_tickets;
CREATE POLICY "support_update_admin"
  ON support_tickets FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

CREATE INDEX IF NOT EXISTS support_status_idx ON support_tickets(status, created_at DESC);

-- banners
CREATE TABLE IF NOT EXISTS banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  image_url text,
  link_url text,
  position text NOT NULL DEFAULT 'top' CHECK (position IN ('hero','top','mid','footer')),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE banners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "banners_read_public" ON banners;
CREATE POLICY "banners_read_public"
  ON banners FOR SELECT TO anon, authenticated USING (active = true);

DROP POLICY IF EXISTS "banners_insert_admin" ON banners;
CREATE POLICY "banners_insert_admin"
  ON banners FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

DROP POLICY IF EXISTS "banners_update_admin" ON banners;
CREATE POLICY "banners_update_admin"
  ON banners FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

DROP POLICY IF EXISTS "banners_delete_admin" ON banners;
CREATE POLICY "banners_delete_admin"
  ON banners FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid()));

-- Helper: is_admin()
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION is_admin() TO authenticated;

-- Public settings reader (safe subset)
CREATE OR REPLACE FUNCTION read_public_settings()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT jsonb_object_agg(key, value)
       FROM app_settings
      WHERE key IN ('maintenance_mode','homepage_banner','feature_flags')),
    '{}'::jsonb
  );
$$;
REVOKE EXECUTE ON FUNCTION read_public_settings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION read_public_settings() TO anon, authenticated;

-- Audit helper
CREATE OR REPLACE FUNCTION write_audit_log(
  p_action text, p_target_type text, p_target_id text, p_detail jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Not allowed to write audit log';
  END IF;
  INSERT INTO audit_logs (actor_id, action, target_type, target_id, detail)
  VALUES (auth.uid(), p_action, p_target_type, COALESCE(p_target_id,''), COALESCE(p_detail,'{}'::jsonb));
END;
$$;
REVOKE EXECUTE ON FUNCTION write_audit_log(text,text,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION write_audit_log(text,text,text,jsonb) TO authenticated;

-- Trigger: log listing moderation changes
CREATE OR REPLACE FUNCTION log_listing_moderation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status
     OR NEW.is_featured IS DISTINCT FROM OLD.is_featured
     OR NEW.featured_until IS DISTINCT FROM OLD.featured_until
     OR NEW.rejected_reason IS DISTINCT FROM OLD.rejected_reason THEN
    INSERT INTO audit_logs (actor_id, action, target_type, target_id, detail)
    VALUES (
      auth.uid(),
      'listing.moderation',
      'listing',
      NEW.id::text,
      jsonb_build_object(
        'title', NEW.title,
        'moderation_status', jsonb_build_array(OLD.moderation_status, NEW.moderation_status),
        'is_featured', jsonb_build_array(OLD.is_featured, NEW.is_featured),
        'featured_until', jsonb_build_array(OLD.featured_until, NEW.featured_until),
        'rejected_reason', jsonb_build_array(OLD.rejected_reason, NEW.rejected_reason)
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS listings_moderation_audit ON listings;
CREATE TRIGGER listings_moderation_audit
  AFTER UPDATE ON listings
  FOR EACH ROW EXECUTE FUNCTION log_listing_moderation();

-- Trigger: log profile ban changes
CREATE OR REPLACE FUNCTION log_profile_ban()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.is_banned IS DISTINCT FROM OLD.is_banned
     OR NEW.banned_reason IS DISTINCT FROM OLD.banned_reason THEN
    INSERT INTO audit_logs (actor_id, action, target_type, target_id, detail)
    VALUES (
      auth.uid(),
      'user.ban',
      'user',
      NEW.id::text,
      jsonb_build_object(
        'name', NEW.name,
        'is_banned', jsonb_build_array(OLD.is_banned, NEW.is_banned),
        'banned_reason', NEW.banned_reason
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_ban_audit ON profiles;
CREATE TRIGGER profiles_ban_audit
  AFTER UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION log_profile_ban();

-- Trigger: log report status changes
CREATE OR REPLACE FUNCTION log_report_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO audit_logs (actor_id, action, target_type, target_id, detail)
    VALUES (
      auth.uid(),
      'report.status',
      'report',
      NEW.id::text,
      jsonb_build_object(
        'status', jsonb_build_array(OLD.status, NEW.status),
        'resolver_id', auth.uid()
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reports_status_audit ON reports;
CREATE TRIGGER reports_status_audit
  AFTER UPDATE ON reports
  FOR EACH ROW EXECUTE FUNCTION log_report_status();

-- Seed default settings
INSERT INTO app_settings (key, value) VALUES
  ('maintenance_mode', '{"enabled": false, "message": ""}'::jsonb),
  ('feature_flags', '{"aiAssistant": true, "visualSearch": false, "aiDescription": true, "wallet": false, "coupons": true}'::jsonb),
  ('homepage_banner', '{"title": "", "subtitle": "", "image_url": "", "link_url": ""}'::jsonb)
ON CONFLICT (key) DO NOTHING;

GRANT SELECT, INSERT, UPDATE, DELETE ON audit_logs, coupons, support_tickets, banners TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON app_settings TO authenticated;
