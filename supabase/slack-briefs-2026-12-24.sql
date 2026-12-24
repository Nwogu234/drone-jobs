-- Claude Live in Slack: one brief per project channel (24 December 2026).
-- Claude Live answers in a channel only when that channel has a brief here.
-- The website saves it when Claude's own Slack account posts one.
-- Only the website's server can read or write the table.
-- Run this whole file once in the Supabase SQL Editor. Safe to run again.
-- The last result row should say 'ok'.

create table if not exists public.slack_briefs (
  channel_id  text primary key,
  project     text not null,
  brief       text not null,
  source_ts   text not null,
  updated_at  timestamptz not null default now()
);

alter table public.slack_briefs enable row level security;

drop policy if exists "Server manages slack briefs" on public.slack_briefs;
create policy "Server manages slack briefs"
  on public.slack_briefs for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

revoke all on public.slack_briefs from anon, authenticated;
grant select, insert, update, delete on public.slack_briefs to anon, authenticated;
grant all on public.slack_briefs to service_role;

select case when to_regclass('public.slack_briefs') is not null then 'ok' else 'MISSING' end as slack_briefs;
