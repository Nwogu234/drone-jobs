-- =============================================================================
-- Drone Jobs: pre-built pilot profiles ("prospects") and the outreach
-- suppression list. Run after schema.sql. Safe to re-run.
--
-- Prospects are drafts built from public business information. They are NEVER
-- shown in the public directory. Only the business itself can see its draft,
-- through the private link in the outreach email, and from there claim it
-- (it becomes a normal pilot listing) or delete it.
-- =============================================================================

create table if not exists public.prospects (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  country_code      text not null,
  business_name     text not null,
  -- company: incorporated (Ltd, LLP, PLC, Pty Ltd, Inc, GmbH...). sole_trader /
  -- partnership: an individual in law. Decides whether a cold email is allowed.
  legal_form        text not null default 'unknown',
  company_number    text,
  licence_ref       text,          -- public regulator reference, e.g. CASA.ReOC.1330
  city              text,
  region            text,
  website           text,
  website_domain    text,
  business_email    text,
  -- Page where the business itself published that address. Required evidence
  -- for Canada (CASL) and Australia (Spam Act) "conspicuous publication".
  email_source_url  text,
  phone             text,
  specialties       text[] not null default '{}',
  summary           text,
  sources           text[] not null default '{}',
  status            text not null default 'ready',
  emailed_at        timestamptz,
  email_count       int4 not null default 0,
  claimed_at        timestamptz,
  claimed_pilot_id  uuid,
  notes             text,
  constraint prospects_country_check
    check (country_code in ('uk','ca','au','ie','ae','za','de','ng','us')),
  constraint prospects_legal_form_check
    check (legal_form in ('company','sole_trader','partnership','unknown')),
  constraint prospects_status_check
    check (status in ('ready','emailed','claimed'))
);

create unique index if not exists prospects_email_key
  on public.prospects (lower(business_email)) where business_email is not null;
create unique index if not exists prospects_domain_key
  on public.prospects (country_code, website_domain) where website_domain is not null;
create index if not exists prospects_status_idx on public.prospects (status, country_code);

-- Anyone who opted out or deleted their draft. Checked before every import and
-- every send batch. Kept after deletion so they are never contacted again.
create table if not exists public.outreach_suppressions (
  value       text primary key,     -- lowercased email address or website domain
  kind        text not null,        -- 'email' | 'domain'
  reason      text not null,        -- 'unsubscribed' | 'removed' | 'bounced' | 'manual'
  created_at  timestamptz not null default now()
);

alter table public.prospects enable row level security;
alter table public.outreach_suppressions enable row level security;

drop policy if exists "Server manages prospects" on public.prospects;
create policy "Server manages prospects"
  on public.prospects for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

drop policy if exists "Server manages suppressions" on public.outreach_suppressions;
create policy "Server manages suppressions"
  on public.outreach_suppressions for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

revoke all on public.prospects from anon, authenticated;
revoke all on public.outreach_suppressions from anon, authenticated;
grant select, insert, update, delete on public.prospects to anon, authenticated;
grant select, insert, update, delete on public.outreach_suppressions to anon, authenticated;
grant all on public.prospects to service_role;
grant all on public.outreach_suppressions to service_role;

-- -----------------------------------------------------------------------------
-- Automatic finder: businesses found on public registers, waiting to have
-- their own website read. See src/lib/prospect-finder.ts.
-- -----------------------------------------------------------------------------
create table if not exists public.prospect_candidates (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  source          text not null,            -- 'casa' | 'companies_house'
  source_ref      text not null,            -- ReOC number or company number
  country_code    text not null,
  business_name   text not null,
  legal_form      text not null default 'unknown',
  company_number  text,
  licence_ref     text,
  city            text,
  region          text,
  source_url      text,
  status          text not null default 'pending', -- pending | added | no_website | no_email | not_drone | blocked
  attempts        int4 not null default 0,
  checked_at      timestamptz,
  website         text,
  constraint prospect_candidates_source_key unique (source, source_ref)
);
create index if not exists prospect_candidates_status_idx on public.prospect_candidates (status, created_at);

create table if not exists public.outreach_state (
  key    text primary key,
  value  text not null
);

alter table public.prospect_candidates enable row level security;
alter table public.outreach_state enable row level security;

drop policy if exists "Server manages candidates" on public.prospect_candidates;
create policy "Server manages candidates"
  on public.prospect_candidates for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

drop policy if exists "Server manages outreach state" on public.outreach_state;
create policy "Server manages outreach state"
  on public.outreach_state for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

revoke all on public.prospect_candidates from anon, authenticated;
revoke all on public.outreach_state from anon, authenticated;
grant select, insert, update, delete on public.prospect_candidates to anon, authenticated;
grant select, insert, update, delete on public.outreach_state to anon, authenticated;
grant all on public.prospect_candidates to service_role;
grant all on public.outreach_state to service_role;
