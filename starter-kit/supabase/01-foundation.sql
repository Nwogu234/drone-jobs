-- =============================================================================
-- 01 Foundation: the security base every project needs.
-- Paste this whole file into Supabase -> SQL Editor -> New query, press Run.
-- Safe to run more than once.
--
-- What it sets up (all learnt on Hire a Drone):
--   * private.is_server()     the database only trusts our own website's server
--   * hit_rate_limit()        one sign-in / AI limit shared by every server copy
--   * email_outbox            emails that failed wait here and are retried daily
--   * sent_notices            each reminder email is sent once, even on retries
--   * email_suppressions      everyone who unsubscribed; never email them again
--
-- After this file, run 02-set-app-secret.sql (with your own secret) once.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- Server identity
-- The website's server proves who it is in one of two ways:
--   1. The "x-app-secret" header (recommended). Only the SHA-256 hash of the
--      secret is stored here, so the secret itself never lives in the database.
--   2. The service_role key, which bypasses row level security entirely.
-- The public (anon) key is in every web page, so it alone must never be
-- enough to read or write private data. Every table below checks is_server().
-- -----------------------------------------------------------------------------
create schema if not exists private;

create table if not exists private.app_config (
  key   text primary key,
  value text not null
);
revoke all on private.app_config from anon, authenticated;
grant usage on schema private to anon, authenticated;

create or replace function private.is_app_server()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.app_config c
    where c.key = 'server_secret_sha256'
      and c.value = encode(
        sha256(convert_to(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-app-secret', ''), 'utf8')),
        'hex'
      )
  );
$$;
revoke all on function private.is_app_server() from public;
grant execute on function private.is_app_server() to anon, authenticated;

create or replace function private.is_server()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_app_server()
      or coalesce(nullif(current_setting('request.jwt.claims', true), '')::json ->> 'role', '') = 'service_role';
$$;
revoke all on function private.is_server() from public;
grant execute on function private.is_server() to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Shared rate limit (admin sign-in, AI calls, anything that costs money)
-- -----------------------------------------------------------------------------
create table if not exists private.rate_limits (
  key       text primary key,
  count     int4 not null,
  reset_at  timestamptz not null
);

create or replace function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  hits int;
begin
  if not private.is_server() then
    return false;
  end if;
  insert into private.rate_limits as r (key, count, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update set
    count = case when r.reset_at < now() then 1 else r.count + 1 end,
    reset_at = case when r.reset_at < now() then now() + make_interval(secs => p_window_seconds) else r.reset_at end
  returning count into hits;
  delete from private.rate_limits where reset_at < now() - interval '1 day';
  return hits <= p_max;
end;
$$;
revoke all on function public.hit_rate_limit(text, int, int) from public;
grant execute on function public.hit_rate_limit(text, int, int) to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Email outbox: nothing is lost when the email service is down
-- -----------------------------------------------------------------------------
create table if not exists public.email_outbox (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  to_email    text not null,
  subject     text not null,
  html        text not null,
  text        text not null,
  reply_to    text,
  attempts    int4 not null default 1,
  last_error  text,
  sent_at     timestamptz
);
create index if not exists email_outbox_pending_idx on public.email_outbox (created_at) where sent_at is null;
alter table public.email_outbox enable row level security;
drop policy if exists "Server only" on public.email_outbox;
create policy "Server only" on public.email_outbox for all to anon, authenticated
  using (private.is_server()) with check (private.is_server());
revoke all on public.email_outbox from anon, authenticated;
grant select, insert, update on public.email_outbox to anon, authenticated;
grant all on public.email_outbox to service_role;

-- -----------------------------------------------------------------------------
-- Sent notices: a reminder keyed "renewal:<account>:<month>" is sent once only
-- -----------------------------------------------------------------------------
create table if not exists public.sent_notices (
  key         text primary key,
  created_at  timestamptz not null default now()
);
alter table public.sent_notices enable row level security;
drop policy if exists "Server only" on public.sent_notices;
create policy "Server only" on public.sent_notices for all to anon, authenticated
  using (private.is_server()) with check (private.is_server());
revoke all on public.sent_notices from anon, authenticated;
grant select, insert on public.sent_notices to anon, authenticated;
grant all on public.sent_notices to service_role;

-- -----------------------------------------------------------------------------
-- Unsubscribes: check this list before every marketing or alert email
-- -----------------------------------------------------------------------------
create table if not exists public.email_suppressions (
  email       text primary key,           -- always lower case
  created_at  timestamptz not null default now(),
  reason      text not null default 'unsubscribed'
                check (reason in ('unsubscribed', 'bounced', 'complained', 'manual'))
);
alter table public.email_suppressions enable row level security;
drop policy if exists "Server only" on public.email_suppressions;
create policy "Server only" on public.email_suppressions for all to anon, authenticated
  using (private.is_server()) with check (private.is_server());
revoke all on public.email_suppressions from anon, authenticated;
grant select, insert, update on public.email_suppressions to anon, authenticated;
grant all on public.email_suppressions to service_role;
