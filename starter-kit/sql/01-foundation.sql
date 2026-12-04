-- =============================================================================
-- 01 Foundation. Paste into Neon -> your project -> SQL Editor, press Run.
-- Safe to run more than once.
--
--   rate_limits         one sign-in / AI limit shared by every server copy
--   email_outbox        emails that failed wait here and are retried daily
--   sent_notices        each reminder email is sent once, even on retries
--   email_suppressions  everyone who unsubscribed; never email them again
--
-- Run the files in order: 01, 02, 03, then 04 (the website's own login), then 90 (check).
-- =============================================================================

create extension if not exists "pgcrypto";

create table if not exists public.rate_limits (
  key       text primary key,
  count     int4 not null,
  reset_at  timestamptz not null
);

-- True while the key is under its limit for the current window.
create or replace function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  hits int;
begin
  insert into public.rate_limits as r (key, count, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update set
    count = case when r.reset_at < now() then 1 else r.count + 1 end,
    reset_at = case when r.reset_at < now() then now() + make_interval(secs => p_window_seconds) else r.reset_at end
  returning count into hits;
  delete from public.rate_limits where reset_at < now() - interval '1 day';
  return hits <= p_max;
end;
$$;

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

-- A reminder keyed "renewal:<account>:<month>" is sent once only.
create table if not exists public.sent_notices (
  key         text primary key,
  created_at  timestamptz not null default now()
);

-- Check this list before every marketing or alert email.
create table if not exists public.email_suppressions (
  email       text primary key,           -- always lower case
  created_at  timestamptz not null default now(),
  reason      text not null default 'unsubscribed'
                check (reason in ('unsubscribed', 'bounced', 'complained', 'manual'))
);
