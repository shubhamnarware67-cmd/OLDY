/*
# OLDY — audit verification changes

Adds a trigger that records an audit log row whenever an admin changes
a user's `verified` status on the `profiles` table.

## 1. New Trigger
- `profiles_verify_audit` — AFTER UPDATE on `profiles`. When `verified`
  changes from its previous value, append an `user.verify` or `user.unverify`
  audit row (depending on direction) with the user's name and old/new state.

The existing `profiles_ban_audit` trigger (action `user.ban`) already covers
ban/unban changes, so no change is needed there.

## 2. Security
- No policy changes. Audit rows are still admin-only (read/insert) per the
  existing `audit_logs` policies. The trigger function is SECURITY DEFINER
  and writes the row on behalf of the acting admin, exactly like the
  existing ban-audit trigger.
*/

CREATE OR REPLACE FUNCTION log_profile_verify()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.verified IS DISTINCT FROM OLD.verified THEN
    INSERT INTO audit_logs (actor_id, action, target_type, target_id, detail)
    VALUES (
      auth.uid(),
      CASE WHEN NEW.verified THEN 'user.verify' ELSE 'user.unverify' END,
      'user',
      NEW.id::text,
      jsonb_build_object(
        'name', NEW.name,
        'verified', jsonb_build_array(OLD.verified, NEW.verified)
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_verify_audit ON profiles;
CREATE TRIGGER profiles_verify_audit
  AFTER UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION log_profile_verify();
