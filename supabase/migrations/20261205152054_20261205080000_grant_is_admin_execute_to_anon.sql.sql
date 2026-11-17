/*
# Fix: grant EXECUTE on is_admin() to anon

1. Bug
- The `listings_read_active` SELECT policy calls `is_admin()`. That policy targets
  `anon, authenticated`, but EXECUTE on `is_admin()` was only granted to `authenticated`.
  Anonymous visitors got "permission denied for function is_admin" (HTTP 401, code 42501)
  on every public listings query (home, browse, listing detail).

2. Security changes
- GRANT EXECUTE ON FUNCTION is_admin() TO anon. Safe: the function only reads the
  `admins` table and returns a boolean; for anonymous callers auth.uid() is null so it
  always returns false. No data is exposed.
- is_superadmin() stays authenticated-only (all its policy usages are TO authenticated).
*/

GRANT EXECUTE ON FUNCTION is_admin() TO anon;
