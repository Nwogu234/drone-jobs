-- =============================================================================
-- Hire a Drone: certificate and insurance on pilot profiles (25 December 2026)
--
-- Everything here is optional for the pilot. Adding it is never needed to join,
-- to be listed or to quote.
--
--   pilot_papers:         one row per pilot who added something: operator
--                         certificate number, the name it is held in, insurer,
--                         insurance end date, and where their proof of insurance
--                         file is kept. Server only.
--   pilot_paper_labels:   public view with yes/no answers only, for the labels on
--                         profiles. No numbers, names or files.
--   pilot-papers bucket:  private file storage, 10 MB a file, PDF or photo. The
--                         site hands out links that work for 10 minutes.
--
-- Run this whole file once in the Supabase SQL Editor. Safe to run again.
-- The last result row should say 'ok' in every column.
-- =============================================================================

create table if not exists public.pilot_papers (
  pilot_id              uuid primary key references public.pilots (id) on delete cascade,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  certificate_number    text,
  certificate_holder    text,
  insurer               text,
  insurance_expires_on  date,
  proof_path            text unique,
  proof_name            text,
  proof_added_at        timestamptz,
  -- The pilot's own choice: clients they have quoted may open the file.
  share_proof           boolean not null default false,
  constraint pilot_papers_lengths check (
    coalesce(char_length(certificate_number), 0) <= 80
    and coalesce(char_length(certificate_holder), 0) <= 120
    and coalesce(char_length(insurer), 0) <= 120
    and coalesce(char_length(proof_name), 0) <= 160
  )
);

alter table public.pilot_papers enable row level security;

drop policy if exists "Server manages pilot papers" on public.pilot_papers;
create policy "Server manages pilot papers"
  on public.pilot_papers for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

revoke all on public.pilot_papers from anon, authenticated;
grant select, insert, update, delete on public.pilot_papers to anon, authenticated;
grant all on public.pilot_papers to service_role;

-- Public view: yes or no only, for listed pilots. Expired insurance counts as no.
create or replace view public.pilot_paper_labels as
  select
    d.pilot_id,
    (d.certificate_number is not null) as has_certificate,
    (d.proof_path is not null
      and (d.insurance_expires_on is null or d.insurance_expires_on >= current_date)) as has_insurance_proof
  from public.pilot_papers d
  join public.pilots p on p.id = d.pilot_id
  where p.is_verified = true
    and upper(btrim(p.business_name)) not like 'TEST MANUS%';

revoke all on public.pilot_paper_labels from anon, authenticated;
grant select on public.pilot_paper_labels to anon, authenticated, service_role;

-- Private file storage, the same way dispute evidence is kept.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pilot-papers', 'pilot-papers', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Pilot papers: server only" on storage.objects;
create policy "Pilot papers: server only"
  on storage.objects
  for all
  to anon, authenticated
  using (bucket_id = 'pilot-papers' and private.is_app_server())
  with check (bucket_id = 'pilot-papers' and private.is_app_server());

-- -----------------------------------------------------------------------------
-- Check: the last row should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when to_regclass('public.pilot_papers') is not null then 'ok' else 'missing' end as pilot_papers,
  case when to_regclass('public.pilot_paper_labels') is not null then 'ok' else 'missing' end as public_labels,
  case when (select relrowsecurity from pg_class where oid = 'public.pilot_papers'::regclass)
    then 'ok' else 'OFF' end as security_rules,
  case when exists (select 1 from storage.buckets where id = 'pilot-papers' and public = false)
    then 'ok' else 'missing' end as private_files;
