-- Source now means lead origin only (not discovery method).
-- Gmail-discovered rows are identified by `source_email_id IS NOT NULL`.
--
-- Final enum:
--   applied_directly     (cold apply on company site / job board)
--   referral_employee    (inside contact referred you)
--   referral_hr          (HR or external recruiter reached out)

-- 1. Backfill existing values to the new vocabulary.
update public.applications set source = 'applied_directly' where source = 'manual';
update public.applications set source = 'applied_directly' where source = 'gmail';
update public.applications set source = 'referral_employee' where source = 'referral';

-- 2. Drop old check constraint, install final one.
alter table public.applications drop constraint if exists applications_source_check;
alter table public.applications add constraint applications_source_check
  check (source in ('applied_directly', 'referral_employee', 'referral_hr'));

-- 3. Change default to applied_directly.
alter table public.applications alter column source set default 'applied_directly';
