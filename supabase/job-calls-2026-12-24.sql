-- =============================================================================
-- Emails to pilots about found jobs near them, and alerts when someone replies.
-- Run found-jobs-2026-12-24.sql first. Safe to run more than once.
-- Nothing is sent until the owner switches it on at /admin/found-jobs.
--
-- 1. job_call_sends: which pilot was told about which job, so nobody is told twice.
-- 2. outreach_replies: replies already seen, so each one alerts the owner once.
--    Kept for 90 days. It is a mailbox log, so it has no activity-log trigger.
-- =============================================================================

create table if not exists public.job_call_sends (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  lead_id text not null,
  -- 'area': told that work exists in the area. 'job': told what the job is.
  detail text not null check (detail in ('area', 'job')),
  pilot_id uuid references public.pilots (id) on delete cascade,
  prospect_id uuid references public.prospects (id) on delete cascade,
  distance_km integer,
  constraint job_call_sends_one_person check (num_nonnulls(pilot_id, prospect_id) = 1)
);
create unique index if not exists job_call_sends_pilot on public.job_call_sends (pilot_id, lead_id, detail) where pilot_id is not null;
-- A pilot without a profile gets one job email in total, whatever happens.
create unique index if not exists job_call_sends_prospect on public.job_call_sends (prospect_id) where prospect_id is not null;

create table if not exists public.outreach_replies (
  id text primary key,
  source text not null check (source in ('instantly', 'inbox')),
  from_email text not null,
  received_at timestamptz not null,
  interest smallint,
  automatic boolean not null default false,
  alerted_at timestamptz
);
create index if not exists outreach_replies_from on public.outreach_replies (from_email);

do $$
declare
  t text;
begin
  foreach t in array array['job_call_sends', 'outreach_replies'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Server only" on public.%I', t);
    execute format(
      'create policy "Server only" on public.%I for all to anon, authenticated
         using ((select private.is_app_server())) with check ((select private.is_app_server()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end;
$$;

drop trigger if exists log_activity on public.job_call_sends;
create trigger log_activity after insert or update or delete on public.job_call_sends
  for each row execute function private.log_activity('id', 'lead_id,detail', 'lead_id', 'pilot_id');

-- -----------------------------------------------------------------------------
-- Check: the row below should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when to_regclass('public.job_call_sends') is not null then 'ok' else 'missing' end as job_emails,
  case when to_regclass('public.outreach_replies') is not null then 'ok' else 'missing' end as replies,
  case when (select bool_and(relrowsecurity) from pg_class
    where oid in ('public.job_call_sends'::regclass, 'public.outreach_replies'::regclass)) then 'ok' else 'OFF' end as security_rules;
