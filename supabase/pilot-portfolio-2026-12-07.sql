-- =============================================================================
-- Hire a Drone: pilot portfolios (7 December 2026)
--
-- Pilots upload photos and short videos of past jobs from their pilot desk.
-- Every file is watermarked on the pilot's own device before it is uploaded,
-- so only the watermarked copy is ever stored. The files live in Vercel Blob
-- (store "hire-a-drone-portfolio"); this table records what each pilot showed.
--
--   pilot_media:       one row per photo or video, with its caption and job type.
--                      hidden_at is set when the admin removes an item.
--   pilot_portfolio:   public view of the items clients may see: verified pilots
--                      only, nothing the admin hid. No contact details.
--
-- Same security as the rest of the site: only the website's server (which
-- sends the app secret) can read or write the table. The public key alone can
-- only read the public view.
--
-- Run this whole file once in the Supabase SQL Editor. Safe to run again.
-- The last result row should say 'ok' in every column.
-- =============================================================================

create table if not exists public.pilot_media (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  pilot_id      uuid not null references public.pilots (id) on delete cascade,
  kind          text not null,
  url           text not null,
  thumb_url     text not null,
  width         int4,
  height        int4,
  duration_s    numeric(6, 1),
  bytes         int8 not null default 0,
  caption       text,
  service_slug  text,
  hidden_at     timestamptz,
  constraint pilot_media_kind_check check (kind in ('photo', 'video')),
  constraint pilot_media_caption_len check (caption is null or char_length(caption) <= 120),
  constraint pilot_media_url_https check (url like 'https://%' and thumb_url like 'https://%')
);

create index if not exists pilot_media_pilot_idx on public.pilot_media (pilot_id, created_at desc);

alter table public.pilot_media enable row level security;

drop policy if exists "Server manages pilot media" on public.pilot_media;
create policy "Server manages pilot media"
  on public.pilot_media for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

revoke all on public.pilot_media from anon, authenticated;
grant select, insert, update, delete on public.pilot_media to anon, authenticated;
grant all on public.pilot_media to service_role;

-- Public view: what clients see on pilot profiles and the pilot roster.
create or replace view public.pilot_portfolio as
  select
    m.id,
    m.created_at,
    m.pilot_id,
    m.kind,
    m.url,
    m.thumb_url,
    m.width,
    m.height,
    m.duration_s,
    m.caption,
    m.service_slug
  from public.pilot_media m
  join public.pilots p on p.id = m.pilot_id
  where m.hidden_at is null
    and p.is_verified = true
    and upper(btrim(p.business_name)) not like 'TEST MANUS%';

revoke all on public.pilot_portfolio from anon, authenticated;
grant select on public.pilot_portfolio to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Check: the last row should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when to_regclass('public.pilot_media') is not null then 'ok' else 'missing' end as pilot_media,
  case when to_regclass('public.pilot_portfolio') is not null then 'ok' else 'missing' end as public_view,
  case when (select relrowsecurity from pg_class where oid = 'public.pilot_media'::regclass)
    then 'ok' else 'OFF' end as security_rules;
