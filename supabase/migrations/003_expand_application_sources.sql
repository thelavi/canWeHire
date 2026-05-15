-- Expand application sources to distinguish referral types and inbound recruiter outreach.
-- Old: manual | referral | gmail
-- New: manual | referral_employee | referral_hr | gmail

-- 1. Backfill existing rows that used the old `referral` value.
update public.applications
set source = 'referral_employee'
where source = 'referral';

-- 2. Drop and recreate the CHECK constraint.
alter table public.applications drop constraint if exists applications_source_check;
alter table public.applications add constraint applications_source_check
  check (source in ('manual', 'referral_employee', 'referral_hr', 'gmail'));
