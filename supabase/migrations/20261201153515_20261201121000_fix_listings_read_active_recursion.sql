/*
# Fix remaining recursive admins query in listings_read_active policy

1. Problem

The first schema migration created a listings SELECT policy named
`listings_read_active` whose USING clause queries the admins table directly:

    (status = 'active' AND moderation_status = 'approved')
    OR user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM admins a WHERE a.id = auth.uid())

Because the admins table's own policy still evaluates during that subquery,
every listing read (including the SELECT that returns a freshly published ad)
could re-enter the admins policy and trigger "infinite recursion detected in
policy for relation admins".

2. Fix

Replace the inline admins subquery with the SECURITY DEFINER helper
`is_admin()`, which reads admins as the table owner and bypasses RLS, ending
the recursion. Semantics unchanged: active+approved listings are public, and
owners or admins additionally see their own/unpublished rows.

3. Security

- No policy becomes looser. Same rows visible, same roles targeted.
- Idempotent: drops the old policy by name before recreating it.
*/

DROP POLICY IF EXISTS "listings_read_active" ON listings;
CREATE POLICY "listings_read_active"
  ON listings FOR SELECT TO anon, authenticated
  USING (
    (status = 'active' AND moderation_status = 'approved')
    OR user_id = auth.uid()
    OR is_admin()
  );
