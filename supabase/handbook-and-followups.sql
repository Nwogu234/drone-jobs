-- =============================================================================
-- Worker handbook and Job Radar follow-ups
-- Run after supabase/admin-team-and-radar.sql. Safe to run more than once.
-- =============================================================================

-- The worker handbook: jobs, rules and how-to guides, edited in /admin/handbook.
create table if not exists public.handbook_entries (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  kind        text not null check (kind in ('task', 'rule', 'guide')),
  title       text not null,
  how_often   text,
  summary     text,
  body        text not null default '',
  sort_order  integer not null default 100,
  updated_by  text
);

create index if not exists handbook_entries_kind_idx on public.handbook_entries (kind, sort_order);

alter table public.handbook_entries enable row level security;

drop policy if exists "Server manages handbook" on public.handbook_entries;
create policy "Server manages handbook"
  on public.handbook_entries for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

revoke all on public.handbook_entries from anon, authenticated;
grant select, insert, update, delete on public.handbook_entries to anon, authenticated;
grant all on public.handbook_entries to service_role;

-- Follow-ups: checking posted radar replies for answers from the person.
alter table public.radar_leads add column if not exists followup_at timestamptz;
alter table public.radar_leads add column if not exists followup_count integer not null default 0;
alter table public.radar_leads add column if not exists followup_answered integer not null default 0;

-- Screenshots added to handbook entries from the admin panel (kept small, served to signed-in admins only).
create table if not exists public.handbook_images (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  content_type  text not null check (content_type in ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
  data_base64   text not null,
  uploaded_by   text
);

alter table public.handbook_images enable row level security;

drop policy if exists "Server manages handbook images" on public.handbook_images;
create policy "Server manages handbook images"
  on public.handbook_images for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

revoke all on public.handbook_images from anon, authenticated;
grant select, insert, update, delete on public.handbook_images to anon, authenticated;
grant all on public.handbook_images to service_role;
