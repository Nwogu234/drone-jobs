-- =============================================================================
-- Drone Jobs: Supabase schema
-- Run this whole file once in the Supabase SQL Editor (Dashboard -> SQL Editor).
-- It is safe to re-run: every statement is idempotent.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- pilots
-- -----------------------------------------------------------------------------
create table if not exists public.pilots (
  id                        uuid primary key default gen_random_uuid(),
  created_at                timestamptz not null default now(),
  country_code              text not null,
  business_name             text not null,
  contact_name              text not null,
  email                     text not null unique,
  whatsapp_phone            text,
  city                      text not null,
  postal_code               text not null,
  latitude                  float8 not null,
  longitude                 float8 not null,
  travel_radius_km          int4 default 50,
  regulator_license_id      text not null,
  certification_level       text not null,
  has_commercial_insurance  boolean default true,
  specialties               text[] not null,
  drone_models              text,
  portfolio_url             text,
  is_verified               boolean default true, -- auto-verified for MVP launch
  is_pro                    boolean default false,
  constraint pilots_country_code_check
    check (country_code in ('uk','ca','au','ie','ae','za','de','ng')),
  constraint pilots_travel_radius_check
    check (travel_radius_km is null or (travel_radius_km between 1 and 2000)),
  constraint pilots_latitude_check check (latitude between -90 and 90),
  constraint pilots_longitude_check check (longitude between -180 and 180)
);

create index if not exists pilots_country_code_idx on public.pilots (country_code);
create index if not exists pilots_verified_idx on public.pilots (is_verified);
create index if not exists pilots_specialties_idx on public.pilots using gin (specialties);
create index if not exists pilots_created_at_idx on public.pilots (created_at desc);

-- -----------------------------------------------------------------------------
-- job_briefs
-- -----------------------------------------------------------------------------
create table if not exists public.job_briefs (
  id                  uuid primary key default gen_random_uuid(),
  created_at          timestamptz not null default now(),
  country_code        text not null,
  client_name         text not null,
  client_email        text not null,
  client_phone        text,
  job_location_query  text not null,
  latitude            float8 not null,
  longitude           float8 not null,
  service_slug        text not null,
  urgency             text not null,
  project_details     text,
  matched_pilot_ids   uuid[],
  constraint job_briefs_country_code_check
    check (country_code in ('uk','ca','au','ie','ae','za','de','ng'))
);

create index if not exists job_briefs_created_at_idx on public.job_briefs (created_at desc);
create index if not exists job_briefs_country_code_idx on public.job_briefs (country_code);

-- -----------------------------------------------------------------------------
-- Row Level Security
--   pilots:     public insert (signup form), public read of verified pilots
--   job_briefs: public insert (quote form), read by service role / admin only
-- The service role key bypasses RLS, which is what the /admin dashboard and
-- the server-side API routes use.
-- -----------------------------------------------------------------------------
alter table public.pilots enable row level security;
alter table public.job_briefs enable row level security;

drop policy if exists "Public can register as a pilot" on public.pilots;
create policy "Public can register as a pilot"
  on public.pilots
  for insert
  to anon, authenticated
  with check (coalesce(is_pro, false) = false);

drop policy if exists "Public can read verified pilots" on public.pilots;
create policy "Public can read verified pilots"
  on public.pilots
  for select
  to anon, authenticated
  using (is_verified = true);

drop policy if exists "Public can submit a job brief" on public.job_briefs;
create policy "Public can submit a job brief"
  on public.job_briefs
  for insert
  to anon, authenticated
  with check (matched_pilot_ids is null);

-- No select / update / delete policy exists for job_briefs, so only the
-- service role (admin) can read client leads.

-- -----------------------------------------------------------------------------
-- Column privileges
-- Public visitors can read verified pilot profiles, but not private contact
-- details (email, WhatsApp number, contact name, postal code). Those columns
-- are only readable with the service role key.
-- -----------------------------------------------------------------------------
revoke all on public.pilots from anon, authenticated;
revoke all on public.job_briefs from anon, authenticated;

grant insert on public.pilots to anon, authenticated;
grant select (
  id,
  created_at,
  country_code,
  business_name,
  city,
  latitude,
  longitude,
  travel_radius_km,
  certification_level,
  has_commercial_insurance,
  specialties,
  drone_models,
  portfolio_url,
  is_verified,
  is_pro
) on public.pilots to anon, authenticated;

grant insert on public.job_briefs to anon, authenticated;

grant all on public.pilots to service_role;
grant all on public.job_briefs to service_role;
