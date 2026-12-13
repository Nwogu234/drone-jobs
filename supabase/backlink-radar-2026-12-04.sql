-- =============================================================================
-- Hire a Drone: Backlink Radar (4 December 2026)
--
-- Once a week the site asks Apify for (1) who ranks on Google for drone
-- services in two countries and (2) which websites link to those competitors.
-- Spam is dropped, the rest is scored and lands in /admin/backlinks with a
-- suggested next step and a draft message. Nothing is sent automatically.
--
--   backlink_countries   countries to watch, with the Google searches used
--   backlink_competitors who ranks in each country (refreshed each run)
--   backlink_jobs        one row per weekly run (progress, Apify cost)
--   backlink_prospects   the queue: one row per (country, linking website)
--
-- Same security as the rest of the site: only the website's server (which
-- sends the app secret) can read or write these tables.
--
-- Run this whole file once in the Supabase SQL Editor. Safe to run again.
-- The last result row should say 'ok' in every column.
-- =============================================================================

create table if not exists public.backlink_countries (
  code         text primary key,
  name         text not null,
  queries      text[] not null,
  enabled      boolean not null default true,
  sort         int not null default 100,
  last_run_at  timestamptz
);

create table if not exists public.backlink_competitors (
  country_code     text not null,
  domain           text not null,
  rank_in_country  int,
  updated_at       timestamptz not null default now(),
  primary key (country_code, domain)
);

create table if not exists public.backlink_jobs (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  finished_at  timestamptz,
  status       text not null check (status in ('serp_running', 'links_running', 'done', 'failed')),
  countries    text[] not null,
  serp_runs    jsonb not null default '[]',
  links_run    jsonb,
  competitors  jsonb not null default '{}',
  cost_usd     numeric not null default 0,
  added        int,
  error        text
);

create table if not exists public.backlink_prospects (
  id             uuid primary key default gen_random_uuid(),
  country_code   text not null,
  domain         text not null,
  kind           text not null check (kind in ('directory', 'news', 'pilot_site', 'other')),
  score          int not null default 0,
  domain_rank    int,
  spam_score     int,
  competitors    text[] not null default '{}',
  status         text not null default 'new' check (status in ('new', 'doing', 'done', 'skipped')),
  action         text not null default '',
  draft_subject  text,
  draft_body     text,
  first_seen_at  timestamptz not null default now(),
  last_seen_at   timestamptz not null default now(),
  done_at        timestamptz,
  unique (country_code, domain)
);

create index if not exists backlink_prospects_queue_idx on public.backlink_prospects (status, score desc);
create index if not exists backlink_jobs_created_idx on public.backlink_jobs (created_at desc);

do $$
declare t text;
begin
  foreach t in array array['backlink_countries', 'backlink_competitors', 'backlink_jobs', 'backlink_prospects'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Server manages %s" on public.%I', t, t);
    execute format(
      'create policy "Server manages %s" on public.%I for all to anon, authenticated using ((select private.is_app_server())) with check ((select private.is_app_server()))',
      t, t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Countries to watch. The 8 launch markets plus the US and Egypt.
-- Add any other country from /admin/backlinks (two-letter code + searches).
insert into public.backlink_countries (code, name, queries, sort) values
  ('uk', 'United Kingdom', array['hire a drone pilot', 'drone survey company', 'drone pilot near me'], 1),
  ('us', 'United States',  array['hire a drone pilot', 'drone services near me', 'find a drone pilot'], 2),
  ('ng', 'Nigeria',        array['hire a drone pilot nigeria', 'drone services nigeria', 'drone survey company lagos'], 3),
  ('ie', 'Ireland',        array['hire a drone pilot ireland', 'drone services ireland', 'drone survey ireland'], 4),
  ('ca', 'Canada',         array['hire a drone pilot canada', 'drone services canada', 'drone survey company canada'], 5),
  ('au', 'Australia',      array['hire a drone pilot australia', 'drone services australia', 'drone survey company australia'], 6),
  ('za', 'South Africa',   array['hire a drone pilot south africa', 'drone services south africa', 'drone survey company johannesburg'], 7),
  ('ae', 'United Arab Emirates', array['hire a drone pilot dubai', 'drone services uae', 'drone survey company dubai'], 8),
  ('de', 'Germany',        array['drohnenpilot buchen', 'drohnen dienstleistungen', 'drohnen vermessung firma'], 9),
  ('eg', 'Egypt',          array['hire a drone pilot egypt', 'drone services egypt', 'drone photography cairo'], 10)
on conflict (code) do nothing;

-- -----------------------------------------------------------------------------
-- Check: the last row should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when to_regclass('public.backlink_prospects') is not null then 'ok' else 'missing' end as tables_created,
  case when (select relrowsecurity from pg_class where oid = 'public.backlink_prospects'::regclass) then 'ok' else 'missing' end as locked_down,
  case when (select count(*) from public.backlink_countries) >= 10 then 'ok' else 'missing' end as countries_loaded;
