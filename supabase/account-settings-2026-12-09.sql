-- =============================================================================
-- Hire a Drone: profile and settings pages for every account (9 December 2026)
--
-- Pilots, clients and admin team members each get a Profile page and a
-- Settings page. This file adds what those pages need:
--
--   pilots (new columns):  bio (a short "about us" shown on the public
--                          profile) and listing_paused_at (the pilot paused
--                          their own listing from Settings).
--   pilot_directory view:  now also shows bio.
--   client_accounts (new columns): email choices (quote emails, reminders).
--   account_requests:      "close my account and delete my data" requests
--                          from any account, for the owner to approve.
--   Column permissions so the website's server can save profile edits and
--   carry out an approved deletion.
--
-- Same security as the rest of the site: only the website's server (which
-- sends the app secret) can read or write these. The public key alone sees
-- nothing new except the bio on the public pilot directory.
--
-- Run this whole file once in the Supabase SQL Editor. Safe to run again.
-- The last result row should say 'ok' in every column.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Pilots
-- -----------------------------------------------------------------------------
alter table public.pilots add column if not exists bio text;
alter table public.pilots add column if not exists listing_paused_at timestamptz;
alter table public.pilots drop constraint if exists pilots_bio_len;
alter table public.pilots add constraint pilots_bio_len check (bio is null or char_length(bio) <= 600);

-- What a pilot can change on their Profile page, plus pausing their listing
-- and what an approved account closure clears.
grant update (
  business_name, contact_name, email, whatsapp_phone, city, postal_code, latitude, longitude,
  travel_radius_km, regulator_license_id, certification_level, has_commercial_insurance,
  specialties, drone_models, portfolio_url, bio, listing_paused_at, whatsapp_opt_in
) on public.pilots to anon, authenticated;

-- Public directory: same rows and columns as before, with bio added at the end.
create or replace view public.pilot_directory as
  select
    id, created_at, country_code, business_name, city, travel_radius_km,
    certification_level, has_commercial_insurance, specialties, drone_models,
    portfolio_url, is_verified, is_pro, bio
  from public.pilots
  where is_verified = true
    and upper(btrim(business_name)) not like 'TEST MANUS%';

revoke all on public.pilot_directory from anon, authenticated;
grant select on public.pilot_directory to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Clients
-- -----------------------------------------------------------------------------
alter table public.client_accounts add column if not exists quote_emails_off_at timestamptz;
alter table public.client_accounts add column if not exists reminder_emails_off_at timestamptz;

-- An approved deletion removes the client's contact details from their old
-- requests (the job itself stays, so pilots' records still add up).
grant update (client_name, client_email, client_phone, job_location_query, project_details)
  on public.job_briefs to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Close-my-account requests (UK GDPR right to erasure: answer within a month)
-- -----------------------------------------------------------------------------
create table if not exists public.account_requests (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  account_type  text not null,
  account_id    uuid not null,
  email         text not null,
  name          text,
  reason        text,
  status        text not null default 'open',
  done_at       timestamptz,
  done_by       text,
  constraint account_requests_type_check check (account_type in ('pilot', 'client')),
  constraint account_requests_status_check check (status in ('open', 'done', 'cancelled')),
  constraint account_requests_reason_len check (reason is null or char_length(reason) <= 500)
);

create index if not exists account_requests_open_idx on public.account_requests (status, created_at desc);
-- One open request per account.
create unique index if not exists account_requests_one_open
  on public.account_requests (account_type, account_id) where status = 'open';

alter table public.account_requests enable row level security;

drop policy if exists "Server manages account requests" on public.account_requests;
create policy "Server manages account requests"
  on public.account_requests for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

revoke all on public.account_requests from anon, authenticated;
grant select, insert, update, delete on public.account_requests to anon, authenticated;
grant all on public.account_requests to service_role;

commit;

-- -----------------------------------------------------------------------------
-- Check: the last row should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'pilots' and column_name = 'bio'
  ) then 'ok' else 'missing' end as pilot_bio,
  case when exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'pilot_directory' and column_name = 'bio'
  ) then 'ok' else 'missing' end as public_bio,
  case when exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'client_accounts' and column_name = 'quote_emails_off_at'
  ) then 'ok' else 'missing' end as client_email_choices,
  case when to_regclass('public.account_requests') is not null then 'ok' else 'missing' end as account_requests,
  case when (select relrowsecurity from pg_class where oid = 'public.account_requests'::regclass)
    then 'ok' else 'OFF' end as security_rules;
