-- Hire a Drone: pilots and client jobs found by the Job Radar (22 Dec 2026).
-- 1. Lets a private draft profile come from a public post: the country can be
--    blank or any country, it carries the lead's id and its own private link
--    key, and it can be held so no automatic email ever goes to it.
-- 2. A place to keep client jobs found in public posts, never shown on the
--    site and never sent to pilots, until the person who posted agrees.
-- Safe to run more than once.

alter table public.prospects alter column country_code drop not null;
alter table public.prospects drop constraint if exists prospects_country_check;
alter table public.prospects add constraint prospects_country_check
  check (country_code is null or country_code ~ '^[a-z]{2}$');
alter table public.prospects add column if not exists lead_ids text[] not null default '{}';
alter table public.prospects add column if not exists link_key text;
alter table public.prospects add column if not exists outreach_hold boolean not null default false;
create unique index if not exists prospects_link_key on public.prospects (link_key) where link_key is not null;

create table if not exists public.pending_client_jobs (
  lead_id      text primary key,
  created_at   timestamptz not null default now(),
  poster_name  text not null,
  platform     text not null,
  place        text,
  country      text,
  posted_on    date,
  needed       text not null,
  timing       text,
  pay          text,
  post_url     text,
  status       text not null default 'awaiting_consent',
  constraint pending_client_jobs_status_check
    check (status in ('awaiting_consent','agreed','declined','date_passed'))
);
alter table public.pending_client_jobs enable row level security;
drop policy if exists "Server manages pending client jobs" on public.pending_client_jobs;
create policy "Server manages pending client jobs"
  on public.pending_client_jobs for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());
revoke all on public.pending_client_jobs from anon, authenticated;
grant select, insert, update, delete on public.pending_client_jobs to anon, authenticated;
grant all on public.pending_client_jobs to service_role;
