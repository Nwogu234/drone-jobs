-- =============================================================================
-- Sending domains: the cold-email domains and mailboxes, their blacklist checks,
-- and the record of retiring one. Edited in /admin/domains.
-- Run after supabase/admin-team-and-radar.sql. Safe to run more than once.
-- =============================================================================

create table if not exists public.sending_domains (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  domain            text not null,
  provider          text not null default 'IONOS',
  mailboxes         text not null default '',
  status            text not null default 'active' check (status in ('active', 'watch', 'listed', 'retired')),
  last_checked_at   timestamptz,
  last_check        jsonb,
  listed_evidence   text,
  paused_in_instantly boolean not null default false,
  cancelled_at_provider boolean not null default false,
  retire_reason     text,
  retired_at        timestamptz,
  handled_by        text,
  notes             text
);

create unique index if not exists sending_domains_domain_key on public.sending_domains (lower(domain));

alter table public.sending_domains enable row level security;

drop policy if exists "Server manages sending domains" on public.sending_domains;
create policy "Server manages sending domains"
  on public.sending_domains for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

revoke all on public.sending_domains from anon, authenticated;
grant select, insert, update, delete on public.sending_domains to anon, authenticated;
grant all on public.sending_domains to service_role;

-- Which starter handbook entries have been added, so new ones are added once
-- and ones a manager removed stay removed.
create table if not exists public.handbook_seeded (
  title      text primary key,
  created_at timestamptz not null default now()
);

alter table public.handbook_seeded enable row level security;

drop policy if exists "Server manages handbook seeding" on public.handbook_seeded;
create policy "Server manages handbook seeding"
  on public.handbook_seeded for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

revoke all on public.handbook_seeded from anon, authenticated;
grant select, insert, update, delete on public.handbook_seeded to anon, authenticated;
grant all on public.handbook_seeded to service_role;
