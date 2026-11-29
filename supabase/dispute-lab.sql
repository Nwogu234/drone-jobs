-- =============================================================================
-- Hire a Drone: Dispute Lab
-- Paste this whole file into the Supabase SQL Editor and press Run.
-- It needs supabase/schema.sql first (it uses private.is_app_server()).
-- Safe to re-run.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- disputes: one row per case
-- -----------------------------------------------------------------------------
create table if not exists public.disputes (
  id                    uuid primary key default gen_random_uuid(),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  reference             text not null unique,
  brief_id              uuid not null references public.job_briefs (id) on delete restrict,
  pilot_id              uuid not null references public.pilots (id) on delete restrict,
  client_email          text not null,
  claimant_role         text not null check (claimant_role in ('client', 'pilot')),
  -- True when the pilot was not one of the pilots we sent this job to.
  pilot_not_matched     boolean not null default false,
  category              text not null,
  amount                numeric(12, 2),
  currency              text,
  status                text not null default 'draft' check (status in (
                          'draft', 'awaiting_response', 'awaiting_review',
                          'decided', 'appealed', 'withdrawn')),
  claimant_statement    text,
  respondent_statement  text,
  claimant_rundown      jsonb,
  respondent_rundown    jsonb,
  submitted_at          timestamptz,
  response_due_at       timestamptz,
  responded_at          timestamptz,
  -- True when the other side missed the deadline and the AI decided on one side's evidence.
  decided_without_reply boolean not null default false,
  ai_draft              jsonb,
  ai_error              text,
  verdict_outcome       text check (verdict_outcome in ('claimant', 'respondent', 'split', 'insufficient')),
  verdict_summary       text,
  verdict_remedy        text,
  strike_party          text check (strike_party in ('pilot', 'client')),
  decided_at            timestamptz,
  decided_by            text,
  appeal_party          text check (appeal_party in ('claimant', 'respondent')),
  appeal_text           text,
  appealed_at           timestamptz,
  appeal_result         text,
  appeal_decided_at     timestamptz,
  claimant_opt_out      boolean not null default false,
  respondent_opt_out    boolean not null default false,
  public_summary        text,
  published_at          timestamptz
);

-- The case gallery is the company's decision. A side can ask for a case to be
-- taken down; these hold their reasons until an admin decides.
alter table public.disputes add column if not exists gallery_request_note text;
alter table public.disputes add column if not exists gallery_request_at timestamptz;

create index if not exists disputes_status_idx on public.disputes (status);
create index if not exists disputes_created_at_idx on public.disputes (created_at desc);
create index if not exists disputes_published_idx on public.disputes (published_at desc) where published_at is not null;
create index if not exists disputes_due_idx on public.disputes (response_due_at) where status = 'awaiting_response';

-- -----------------------------------------------------------------------------
-- dispute_access: private links for each side (only a hash of the link is stored)
-- -----------------------------------------------------------------------------
create table if not exists public.dispute_access (
  token_hash  text primary key,
  dispute_id  uuid not null references public.disputes (id) on delete cascade,
  party       text not null check (party in ('claimant', 'respondent')),
  email       text not null,
  created_at  timestamptz not null default now()
);

create index if not exists dispute_access_dispute_idx on public.dispute_access (dispute_id);

-- -----------------------------------------------------------------------------
-- dispute_evidence: files each side uploaded (the files live in private storage)
-- -----------------------------------------------------------------------------
create table if not exists public.dispute_evidence (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  dispute_id    uuid not null references public.disputes (id) on delete cascade,
  party         text not null check (party in ('claimant', 'respondent')),
  storage_path  text not null unique,
  file_name     text not null,
  mime_type     text not null,
  size_bytes    bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  submitted     boolean not null default false
);

create index if not exists dispute_evidence_dispute_idx on public.dispute_evidence (dispute_id);

-- -----------------------------------------------------------------------------
-- strikes: given to a pilot or a client when an admin approves a verdict
-- -----------------------------------------------------------------------------
create table if not exists public.strikes (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  dispute_id    uuid references public.disputes (id) on delete set null,
  party_type    text not null check (party_type in ('pilot', 'client')),
  pilot_id      uuid references public.pilots (id) on delete cascade,
  client_email  text,
  reason        text not null,
  expires_at    timestamptz not null,
  revoked_at    timestamptz,
  revoked_reason text,
  check ((party_type = 'pilot' and pilot_id is not null) or (party_type = 'client' and client_email is not null))
);

create index if not exists strikes_pilot_idx on public.strikes (pilot_id);
create index if not exists strikes_client_idx on public.strikes (client_email);

-- When a pilot reaches the strike limit they are hidden and get no new jobs.
alter table public.pilots add column if not exists suspended_at timestamptz;

-- -----------------------------------------------------------------------------
-- Public case gallery: anonymous votes and opinions (opinions only, never change outcomes)
-- -----------------------------------------------------------------------------
create table if not exists public.dispute_votes (
  dispute_id  uuid not null references public.disputes (id) on delete cascade,
  voter_hash  text not null,
  fair        boolean not null,
  created_at  timestamptz not null default now(),
  primary key (dispute_id, voter_hash)
);

create table if not exists public.dispute_opinions (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  dispute_id  uuid not null references public.disputes (id) on delete cascade,
  voter_hash  text not null,
  body        text not null check (char_length(body) between 3 and 600),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'hidden'))
);

create index if not exists dispute_opinions_dispute_idx on public.dispute_opinions (dispute_id, status);

-- -----------------------------------------------------------------------------
-- Row Level Security: only the website's server can read or write any of this.
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['disputes', 'dispute_access', 'dispute_evidence', 'strikes', 'dispute_votes', 'dispute_opinions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Server only" on public.%I', t);
    execute format(
      'create policy "Server only" on public.%I for all to anon, authenticated using (private.is_app_server()) with check (private.is_app_server())',
      t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- The server also needs to suspend and restore pilots.
drop policy if exists "Server can update pilots" on public.pilots;
create policy "Server can update pilots"
  on public.pilots
  for update
  to anon, authenticated
  using (private.is_app_server())
  with check (private.is_app_server());
grant update (is_verified, suspended_at) on public.pilots to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Private evidence storage. Files are never public: the site hands out links
-- that work for 10 minutes, only to the two sides of a case and to admins.
-- 50 MB per file (the most the Supabase free plan allows). Photos, videos, PDFs.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'dispute-evidence',
  'dispute-evidence',
  false,
  52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
        'video/mp4', 'video/quicktime', 'video/webm', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Dispute evidence: server only" on storage.objects;
create policy "Dispute evidence: server only"
  on storage.objects
  for all
  to anon, authenticated
  using (bucket_id = 'dispute-evidence' and private.is_app_server())
  with check (bucket_id = 'dispute-evidence' and private.is_app_server());

-- -----------------------------------------------------------------------------
-- Follow-up questions: before it recommends a decision, the AI (or an admin)
-- can ask either side questions or for more evidence, in rounds, each with a
-- deadline.
-- -----------------------------------------------------------------------------
alter table public.disputes drop constraint if exists disputes_status_check;
alter table public.disputes add constraint disputes_status_check check (status in (
  'draft', 'awaiting_response', 'awaiting_info', 'awaiting_review', 'decided', 'appealed', 'withdrawn'));
alter table public.disputes add column if not exists info_round integer not null default 0;
alter table public.disputes add column if not exists info_due_at timestamptz;
alter table public.dispute_evidence add column if not exists round integer not null default 0;

create table if not exists public.dispute_questions (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  dispute_id   uuid not null references public.disputes (id) on delete cascade,
  round        integer not null,
  party        text not null check (party in ('claimant', 'respondent')),
  asked_by     text not null default 'ai' check (asked_by in ('ai', 'admin')),
  question     text not null,
  answer       text,
  answered_at  timestamptz
);

create index if not exists dispute_questions_dispute_idx on public.dispute_questions (dispute_id, round);

alter table public.dispute_questions enable row level security;
drop policy if exists "Server only" on public.dispute_questions;
create policy "Server only" on public.dispute_questions for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());
revoke all on public.dispute_questions from anon, authenticated;
grant select, insert, update, delete on public.dispute_questions to anon, authenticated;
grant all on public.dispute_questions to service_role;
