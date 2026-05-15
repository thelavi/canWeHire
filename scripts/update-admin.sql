-- Update admin email and/or password.
--
-- 1. Generate password hash locally first:
--      npx tsx scripts/hash-password.ts 'YourNewStrongPassword123!'
--    Copy the full `scrypt$v1$...$...` output.
--
-- 2. Replace placeholders below, then run in Supabase SQL Editor.
--
-- Either match the EXISTING admin by their current email, or by id if you know it.

-- ── 2a. Inspect current admins (safe, read-only) ──
select id, email, name, role, created_at
from public.users
where role = 'admin'
order by created_at;

-- ── 2b. Update email + password for one admin ──
-- Replace:
--   'old-admin@example.com'       → current admin email
--   'new-admin@example.com'       → new email (or keep same if only password changes)
--   'scrypt$v1$<salt>$<derived>'  → output from hash-password.ts
update public.users
set
  email = 'new-admin@example.com',
  password_hash = 'scrypt$v1$REPLACE_WITH_GENERATED_HASH'
where email = 'old-admin@example.com'
  and role = 'admin'
returning id, email, role, name;

-- ── 2c. Password-only update (keep email) ──
-- update public.users
-- set password_hash = 'scrypt$v1$REPLACE_WITH_GENERATED_HASH'
-- where email = 'admin@example.com'
--   and role = 'admin'
-- returning id, email;

-- ── 2d. Email-only update (keep password) ──
-- update public.users
-- set email = 'new-admin@example.com'
-- where email = 'old-admin@example.com'
--   and role = 'admin'
-- returning id, email;
