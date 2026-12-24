-- =============================================================================
-- Found jobs: one-off jobs and full-time vacancies, kept apart, with map
-- positions and pilot matching. Run activity-log-2026-12-24.sql first.
-- Safe to run more than once. Nothing here puts a job on the public site.
--
-- 1. pending_client_jobs (one-off jobs found in public posts) gets a map
--    position and the proof that the poster agreed.
-- 2. vacancies: full-time roles, in their own table. Quotes, credits and pilot
--    alerts only ever read job_briefs, so a vacancy can never cost a pilot
--    credits. "Authorised" needs the employer's written permission on file.
-- 3. job_matches: which pilot suits which job. Only a pilot with a claimed
--    profile can be marked as agreed or sent.
-- 4. prospects get a map position.
-- =============================================================================

alter table public.pending_client_jobs add column if not exists latitude double precision;
alter table public.pending_client_jobs add column if not exists longitude double precision;
alter table public.pending_client_jobs add column if not exists agreed_proof text;
alter table public.pending_client_jobs add column if not exists agreed_at timestamptz;
alter table public.pending_client_jobs drop constraint if exists pending_client_jobs_status_check;
alter table public.pending_client_jobs add constraint pending_client_jobs_status_check
  check (status in ('awaiting_consent', 'contacted', 'agreed', 'declined', 'date_passed', 'filled', 'closed'));
-- "Agreed" without proof is refused. Rows already there are not checked.
alter table public.pending_client_jobs drop constraint if exists pending_client_jobs_agreed_proof;
alter table public.pending_client_jobs add constraint pending_client_jobs_agreed_proof
  check (status <> 'agreed' or length(btrim(coalesce(agreed_proof, ''))) >= 10) not valid;

create table if not exists public.vacancies (
  lead_id text primary key,
  created_at timestamptz not null default now(),
  employer_name text not null,
  platform text,
  place text,
  country text,
  latitude double precision,
  longitude double precision,
  posted_on date,
  role text not null,
  requirements text,
  pay text,
  post_url text,
  status text not null default 'found'
    check (status in ('found', 'contacted', 'authorised', 'declined', 'filled', 'closed')),
  authority_proof text,
  authority_at timestamptz,
  -- UK Conduct Regulations 2003, regulation 27: no advert without the employer's authority.
  constraint vacancies_authority_proof
    check (status <> 'authorised' or length(btrim(coalesce(authority_proof, ''))) >= 10)
);

alter table public.prospects add column if not exists latitude double precision;
alter table public.prospects add column if not exists longitude double precision;

create table if not exists public.job_matches (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  track text not null check (track in ('one_off', 'full_time')),
  lead_id text not null,
  pilot_id uuid references public.pilots (id) on delete cascade,
  prospect_id uuid references public.prospects (id) on delete cascade,
  distance_km integer,
  status text not null default 'shortlisted'
    check (status in ('shortlisted', 'asked', 'interested', 'agreed', 'sent', 'declined')),
  constraint job_matches_one_person check (num_nonnulls(pilot_id, prospect_id) = 1),
  constraint job_matches_only_claimed check (status not in ('agreed', 'sent') or pilot_id is not null)
);
create unique index if not exists job_matches_pilot on public.job_matches (track, lead_id, pilot_id) where pilot_id is not null;
create unique index if not exists job_matches_prospect on public.job_matches (track, lead_id, prospect_id) where prospect_id is not null;

do $$
declare
  t text;
begin
  foreach t in array array['vacancies', 'job_matches'] loop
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

-- Record changes to the new tables in the activity log.
drop trigger if exists log_activity on public.vacancies;
create trigger log_activity after insert or update or delete on public.vacancies
  for each row execute function private.log_activity('lead_id', 'lead_id,role', 'lead_id', '');
drop trigger if exists log_activity on public.job_matches;
create trigger log_activity after insert or update or delete on public.job_matches
  for each row execute function private.log_activity('id', 'lead_id,status', 'lead_id', 'pilot_id');

-- -----------------------------------------------------------------------------
-- Check: the row below should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when to_regclass('public.vacancies') is not null then 'ok' else 'missing' end as vacancies,
  case when to_regclass('public.job_matches') is not null then 'ok' else 'missing' end as matches,
  case when (select count(*) from information_schema.columns
    where table_schema = 'public' and column_name = 'latitude' and table_name in ('pending_client_jobs', 'prospects')) = 2
    then 'ok' else 'missing' end as map_positions,
  case when (select bool_and(relrowsecurity) from pg_class
    where oid in ('public.vacancies'::regclass, 'public.job_matches'::regclass)) then 'ok' else 'OFF' end as security_rules;
