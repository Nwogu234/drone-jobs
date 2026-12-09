-- Hire a Drone: open the United States (9 Dec 2026).
-- Lets US pilots sign up and US drone businesses be saved as private draft
-- profiles for the claim emails. Safe to run more than once.
-- Paste into Supabase > SQL Editor and press Run.

alter table public.pilots drop constraint if exists pilots_country_code_check;
alter table public.pilots add constraint pilots_country_code_check
  check (country_code in ('uk','ca','au','ie','ae','za','de','ng','us'));

alter table public.prospects drop constraint if exists prospects_country_check;
alter table public.prospects add constraint prospects_country_check
  check (country_code in ('uk','ca','au','ie','ae','za','de','ng','us'));

-- Check: both lines should end with 'us'.
select conname, pg_get_constraintdef(oid)
from pg_constraint
where conname in ('pilots_country_code_check', 'prospects_country_check');
