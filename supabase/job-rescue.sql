-- =============================================================================
-- Hire a Drone: job rescue. When a real job has no pilot, businesses found
-- near it are recorded here, one row per business per job. Run after
-- outreach.sql. Safe to re-run.
-- =============================================================================
create table if not exists public.job_rescues (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  brief_id          uuid not null,
  prospect_id       uuid,
  business_name     text not null,
  website           text,
  email             text,
  phone             text,
  country_code      text not null,
  source            text not null,      -- 'draft' | 'register' | 'web'
  -- sent: handed to the sending tool. waiting: allowed, sending tool not set up.
  -- blocked: the email rules say no. no_email: no published address.
  -- manual: outside our countries, contact by hand. claimed: they claimed and got the job.
  status            text not null,
  reason            text,
  claimed_pilot_id  uuid,
  constraint job_rescues_brief_business_key unique (brief_id, business_name)
);
create index if not exists job_rescues_brief_idx on public.job_rescues (brief_id);
create index if not exists job_rescues_prospect_idx on public.job_rescues (prospect_id, created_at desc);

alter table public.job_rescues enable row level security;
drop policy if exists "Server manages job rescues" on public.job_rescues;
create policy "Server manages job rescues"
  on public.job_rescues for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());
revoke all on public.job_rescues from anon, authenticated;
grant select, insert, update, delete on public.job_rescues to anon, authenticated;
grant all on public.job_rescues to service_role;
