-- =============================================================================
-- Admin team logins and the Job Radar
-- Run this after supabase/schema.sql (it uses private.is_app_server()).
-- Safe to run more than once.
--
--   admin_users  people who sign in to /admin with their own email and
--                password. The owner ("Lord admin") is NOT stored here: the
--                owner signs in with ADMIN_PASSWORD, so nobody in this table
--                can ever change or remove the owner.
--   radar_leads  public social posts where someone asks for a drone pilot,
--                with a drafted reply, waiting for a team member to post it.
--   radar_scans  one row per scan, so the dashboard knows when it last looked.
-- =============================================================================

create table if not exists public.admin_users (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  email            text not null,
  name             text not null,
  role             text not null check (role in ('management', 'worker')),
  password_hash    text not null,
  -- Bumped on password reset, role change or removal: signs the person out everywhere.
  session_version  integer not null default 1,
  is_active        boolean not null default true,
  last_login_at    timestamptz
);

create unique index if not exists admin_users_email_key on public.admin_users (lower(email));

create table if not exists public.radar_leads (
  id             uuid primary key default gen_random_uuid(),
  found_at       timestamptz not null default now(),
  source         text not null check (source in ('reddit', 'bluesky', 'web', 'manual')),
  external_id    text not null,
  url            text,
  author         text,
  title          text,
  body           text not null,
  posted_at      timestamptz,
  confidence     integer not null default 0 check (confidence between 0 and 100),
  service_slug   text,
  location       text,
  country_code   text,
  reason         text,
  draft_reply    text not null default '',
  quote_url      text,
  status         text not null default 'new' check (status in ('new', 'posted', 'skipped')),
  assigned_to    uuid references public.admin_users (id) on delete set null,
  handled_by     text,
  handled_at     timestamptz,
  reply_url      text,
  constraint radar_leads_external_key unique (source, external_id)
);

create index if not exists radar_leads_status_idx on public.radar_leads (status, found_at desc);
create index if not exists radar_leads_assigned_idx on public.radar_leads (assigned_to);

create table if not exists public.radar_scans (
  id           uuid primary key default gen_random_uuid(),
  started_at   timestamptz not null default now(),
  trigger      text not null,
  found        integer not null default 0,
  added        integer not null default 0,
  notes        text
);

create index if not exists radar_scans_started_idx on public.radar_scans (started_at desc);

alter table public.admin_users enable row level security;
alter table public.radar_leads enable row level security;
alter table public.radar_scans enable row level security;

drop policy if exists "Server manages admin users" on public.admin_users;
create policy "Server manages admin users"
  on public.admin_users for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

drop policy if exists "Server manages radar leads" on public.radar_leads;
create policy "Server manages radar leads"
  on public.radar_leads for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

drop policy if exists "Server manages radar scans" on public.radar_scans;
create policy "Server manages radar scans"
  on public.radar_scans for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

revoke all on public.admin_users, public.radar_leads, public.radar_scans from anon, authenticated;
grant select, insert, update, delete on public.admin_users, public.radar_leads, public.radar_scans
  to anon, authenticated;
grant all on public.admin_users, public.radar_leads, public.radar_scans to service_role;
