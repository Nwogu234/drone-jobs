-- =============================================================================
-- Hire a Drone: Job Radar -> Muse lead emails (14 December 2026)
--
-- The Job Radar emails each high-confidence lead, one email per lead, to the
-- mailbox in RADAR_MUSE_EMAIL so the Muse assistant can check the post and
-- draft a reply for approval. This table remembers every post link that was
-- emailed (or checked and turned down), so a link is never emailed twice.
--
--   radar_muse_sent:  one row per post link (cleaned up: no tracking bits,
--                     no "www."), with the lead it came from and what happened.
--
-- Same security as the rest of the site: only the website's server (which
-- sends the app secret) can read or write the table.
--
-- Run this whole file once in the Supabase SQL Editor. Safe to run again.
-- The last result row should say 'ok'.
-- =============================================================================

create table if not exists public.radar_muse_sent (
  post_url    text primary key,
  lead_id     uuid references public.radar_leads (id) on delete set null,
  created_at  timestamptz not null default now(),
  status      text not null default 'sending',
  sent_to     text,
  subject     text,
  note        text,
  constraint radar_muse_sent_status_check check (status in ('sending', 'sent', 'skipped'))
);

create index if not exists radar_muse_sent_created_idx on public.radar_muse_sent (created_at desc);

alter table public.radar_muse_sent enable row level security;

drop policy if exists "Server manages muse lead emails" on public.radar_muse_sent;
create policy "Server manages muse lead emails"
  on public.radar_muse_sent for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

revoke all on public.radar_muse_sent from anon, authenticated;
grant select, insert, update, delete on public.radar_muse_sent to anon, authenticated;
grant all on public.radar_muse_sent to service_role;

select case when to_regclass('public.radar_muse_sent') is not null then 'ok' else 'MISSING' end as radar_muse_sent;
