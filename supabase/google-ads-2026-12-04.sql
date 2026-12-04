-- =============================================================================
-- Hire a Drone: Google Ads tracking (4 December 2026)
--
-- ad_attributions: one row per quote request that came from a Google ad.
-- Holds the campaign, ad group and keyword from the ad's link and Google's
-- click id. No names, emails or addresses (those stay on job_briefs).
-- The Google Ads script reads counts from /api/ads/feed to measure the cost
-- of each real job request and pause keywords that bring none.
--
-- Same security as the rest of the site: only the website's server (which
-- sends the app secret) can read or write it.
--
-- Run this whole file once in the Supabase SQL Editor. Safe to run again.
-- The last result row should say 'ok' in every column.
-- =============================================================================

create table if not exists public.ad_attributions (
  brief_id      uuid primary key references public.job_briefs (id) on delete cascade,
  created_at    timestamptz not null default now(),
  gclid         text,
  source        text,
  medium        text,
  campaign      text,
  ad_group      text,
  keyword       text,
  landing_path  text,
  is_test       boolean not null default false
);

create index if not exists ad_attributions_created_idx on public.ad_attributions (created_at desc);

alter table public.ad_attributions enable row level security;

drop policy if exists "Server manages ad attributions" on public.ad_attributions;
create policy "Server manages ad attributions"
  on public.ad_attributions for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

revoke all on public.ad_attributions from anon, authenticated;
grant select, insert on public.ad_attributions to anon, authenticated;
grant all on public.ad_attributions to service_role;

-- -----------------------------------------------------------------------------
-- Check: the last row should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when to_regclass('public.ad_attributions') is not null then 'ok' else 'missing' end as table_created,
  case when (select relrowsecurity from pg_class where oid = 'public.ad_attributions'::regclass)
       then 'ok' else 'missing' end as locked_down;
