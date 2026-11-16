/*
# Fix "infinite recursion detected in policy for relation admins"

1. Problem

The `admins` table's own SELECT policy queried the `admins` table inside its
USING clause:

    USING (auth.uid() = id OR EXISTS (SELECT 1 FROM admins a
      WHERE a.id = auth.uid() AND a.role = 'superadmin'))

Every other policy that also queried `admins` (listings, audit_logs, coupons,
banners, support_tickets, reports, app_settings) therefore re-entered the
admins policy, which queried admins again — Postgres detects the cycle and
raises "infinite recursion detected in policy for relation admins". This broke
publishing an ad on /sell, because the listings SELECT policy is evaluated to
return the newly inserted row.

2. Fix

Introduce SECURITY DEFINER helper functions that read `admins` as the owner
(bypassing RLS, so no re-entry), and rewrite every admin-check predicate to
call the helper instead of querying the table directly:

- `is_admin()` — already existed but was unused by policies; kept and reused.
- `is_superadmin()` — new helper for the superadmin-only checks.
- The `admins` table policy now uses `is_superadmin()` instead of a
  self-referencing subquery. auth.uid() = id needs no helper and stays.

3. Security

- Both helpers are SECURITY DEFINER with a pinned search_path, EXECUTE
  revoked from PUBLIC/anon, granted to authenticated only.
- Access semantics are unchanged: the same role checks now run through the
  definer functions instead of inline subqueries. No policy became looser.

4. Notes

- Migration is idempotent: every policy is dropped with IF EXISTS first, and
  the helper uses CREATE OR REPLACE.
- The trigger functions (guard_listing_sensitive_columns,
  guard_profile_ban_column) are SECURITY DEFINER / run server-side, so their
  direct admins queries do not recurse; they are left untouched.
*/

-- Helper functions (SECURITY DEFINER breaks the policy recursion)
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION is_superadmin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid() AND a.role = 'superadmin');
$$;

REVOKE EXECUTE ON FUNCTION is_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION is_superadmin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION is_superadmin() TO authenticated;

-- admins table: replace the self-referencing policy
DROP POLICY IF EXISTS "admins_read_self_or_superadmin" ON admins;
CREATE POLICY "admins_read_self_or_superadmin"
  ON admins FOR SELECT TO authenticated
  USING (auth.uid() = id OR is_superadmin());

-- listings
DROP POLICY IF EXISTS "listings_select_public_or_owner_or_admin" ON listings;
CREATE POLICY "listings_select_public_or_owner_or_admin"
  ON listings FOR SELECT TO anon, authenticated
  USING (
    (status = 'active' AND moderation_status = 'approved')
    OR user_id = auth.uid()
    OR is_admin()
  );

DROP POLICY IF EXISTS "listings_update_admin" ON listings;
CREATE POLICY "listings_update_admin"
  ON listings FOR UPDATE TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

-- audit_logs
DROP POLICY IF EXISTS "audit_logs_read_admin" ON audit_logs;
CREATE POLICY "audit_logs_read_admin"
  ON audit_logs FOR SELECT TO authenticated
  USING (is_admin());

DROP POLICY IF EXISTS "audit_logs_insert_admin" ON audit_logs;
CREATE POLICY "audit_logs_insert_admin"
  ON audit_logs FOR INSERT TO authenticated
  WITH CHECK (is_admin());

-- app_settings
DROP POLICY IF EXISTS "app_settings_read_superadmin" ON app_settings;
CREATE POLICY "app_settings_read_superadmin"
  ON app_settings FOR SELECT TO authenticated
  USING (is_superadmin());

DROP POLICY IF EXISTS "app_settings_update_superadmin" ON app_settings;
CREATE POLICY "app_settings_update_superadmin"
  ON app_settings FOR UPDATE TO authenticated
  USING (is_superadmin())
  WITH CHECK (is_superadmin());

DROP POLICY IF EXISTS "app_settings_insert_superadmin" ON app_settings;
CREATE POLICY "app_settings_insert_superadmin"
  ON app_settings FOR INSERT TO authenticated
  WITH CHECK (is_superadmin());

-- coupons
DROP POLICY IF EXISTS "coupons_read_admin" ON coupons;
CREATE POLICY "coupons_read_admin"
  ON coupons FOR SELECT TO authenticated
  USING (is_admin());

DROP POLICY IF EXISTS "coupons_insert_admin" ON coupons;
CREATE POLICY "coupons_insert_admin"
  ON coupons FOR INSERT TO authenticated
  WITH CHECK (is_admin());

DROP POLICY IF EXISTS "coupons_update_admin" ON coupons;
CREATE POLICY "coupons_update_admin"
  ON coupons FOR UPDATE TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

DROP POLICY IF EXISTS "coupons_delete_admin" ON coupons;
CREATE POLICY "coupons_delete_admin"
  ON coupons FOR DELETE TO authenticated
  USING (is_admin());

-- support_tickets
DROP POLICY IF EXISTS "support_read_own_or_admin" ON support_tickets;
CREATE POLICY "support_read_own_or_admin"
  ON support_tickets FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR is_admin());

DROP POLICY IF EXISTS "support_update_admin" ON support_tickets;
CREATE POLICY "support_update_admin"
  ON support_tickets FOR UPDATE TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

-- banners
DROP POLICY IF EXISTS "banners_insert_admin" ON banners;
CREATE POLICY "banners_insert_admin"
  ON banners FOR INSERT TO authenticated
  WITH CHECK (is_admin());

DROP POLICY IF EXISTS "banners_update_admin" ON banners;
CREATE POLICY "banners_update_admin"
  ON banners FOR UPDATE TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

DROP POLICY IF EXISTS "banners_delete_admin" ON banners;
CREATE POLICY "banners_delete_admin"
  ON banners FOR DELETE TO authenticated
  USING (is_admin());

-- reports
DROP POLICY IF EXISTS "reports_read_reporter_or_admin" ON reports;
CREATE POLICY "reports_read_reporter_or_admin"
  ON reports FOR SELECT TO authenticated
  USING (auth.uid() = reporter_id OR is_admin());

DROP POLICY IF EXISTS "reports_update_admin" ON reports;
CREATE POLICY "reports_update_admin"
  ON reports FOR UPDATE TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());
