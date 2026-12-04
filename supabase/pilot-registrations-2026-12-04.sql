-- =============================================================================
-- Hire a Drone: pilot registrations from any country (4 December 2026)
--
-- Pilots can only get jobs in the 8 launch countries. Pilots everywhere else
-- can now register for their country at /join/worldwide, so we know where the
-- supply is and can open a country once enough pilots have registered.
--
--   pilot_registrations: one row per pilot per country. A registration does
--                        not list the pilot publicly and sends them no jobs.
--                        They get one confirmation email, and launch news for
--                        their country only if they ticked the box.
--
-- Same security as the rest of the site: only the website's server (which
-- sends the app secret) can read or write this table.
--
-- Run this whole file once in the Supabase SQL Editor. Safe to run again.
-- The last result row should say 'ok' in every column.
-- =============================================================================

create table if not exists public.pilot_registrations (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  country_code       text not null check (country_code ~ '^[a-z]{2}$'),
  business_name      text not null,
  contact_name       text not null,
  email              text not null,
  city               text not null,
  licence_ref        text,
  specialties        text[] not null default '{}',
  website            text,
  launch_updates     boolean not null default false,
  source             text,
  constraint pilot_registrations_email_country_key unique (email, country_code)
);

create index if not exists pilot_registrations_country_idx on public.pilot_registrations (country_code);

alter table public.pilot_registrations enable row level security;

drop policy if exists "Server manages pilot registrations" on public.pilot_registrations;
create policy "Server manages pilot registrations"
  on public.pilot_registrations for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

revoke all on public.pilot_registrations from anon, authenticated;
grant select, insert, update, delete on public.pilot_registrations to anon, authenticated;
grant all on public.pilot_registrations to service_role;

-- -----------------------------------------------------------------------------
-- Check: the last row should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when to_regclass('public.pilot_registrations') is not null then 'ok' else 'missing' end as pilot_registrations,
  case when (select relrowsecurity from pg_class where oid = 'public.pilot_registrations'::regclass)
    then 'ok' else 'OFF' end as security_rules;
