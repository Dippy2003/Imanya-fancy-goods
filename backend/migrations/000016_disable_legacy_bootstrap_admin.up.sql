-- 000016_disable_legacy_bootstrap_admin.up.sql
-- Turns off the administrator seeded in 000002, whose password is published in old docs.
-- Only the seeded row is touched, and only while it still has the known legacy password hash,
-- so an administrator who has already changed that password keeps working.
-- The row is kept, not deleted: cmd/bootstrap-admin reactivates it with a private password.
-- Safe to run again: migrations are re-applied on every start, and once the password has been
-- replaced the WHERE clause no longer matches.

UPDATE users
SET is_active = FALSE,
    updated_at = NOW()
WHERE id = '00000000-0000-0000-0000-000000000001'
  AND role_id = 1
  AND password_hash = '$2a$10$m8P9pwu8VlUR3o.SJB/ur.UmmZ/XsGkXtC5Q6jp.kcZfB5EDdOlWW'
  AND is_active = TRUE;
