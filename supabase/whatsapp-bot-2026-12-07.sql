-- =============================================================================
-- Hire a Drone: WhatsApp bot (7 December 2026)
--
-- whatsapp_contacts: one row per WhatsApp number that has talked to us or
--   asked for tips. Remembers when they last wrote to us (Meta lets us reply
--   free for 24 hours after that), whether they said yes to feature tips,
--   and how far through the tips they are.
-- whatsapp_messages: a log of every WhatsApp message in and out, so the admin
--   page can show what the bot said and what it cost, and so the monthly
--   spending cap on paid tips can be checked.
--
-- Same security as the rest of the site: only the website's server (which
-- sends the app secret) can read or write these tables.
--
-- Run this whole file once in the Supabase SQL Editor. Safe to run again.
-- The last result row should say 'ok' in every column.
-- =============================================================================

create table if not exists public.whatsapp_contacts (
  -- Digits only, with country code (447700900123).
  phone              text primary key,
  created_at         timestamptz not null default now(),
  pilot_id           uuid references public.pilots (id) on delete set null,
  -- Last message they sent us. Free replies are allowed for 24 hours after it.
  last_inbound_at    timestamptz,
  -- Said yes to occasional feature tips (separate from job alerts).
  tips_opt_in        boolean not null default false,
  tips_opt_in_at     timestamptz,
  tips_opt_out_at    timestamptz,
  -- How many tips from the list they have had, and when the last one went.
  tips_sent          int4 not null default 0,
  last_tip_at        timestamptz,
  -- AI answers today (a cap stops one number running up the AI bill).
  ai_day             date,
  ai_replies         int4 not null default 0,
  constraint whatsapp_contacts_phone_shape check (phone ~ '^[0-9]{7,15}$')
);

create index if not exists whatsapp_contacts_pilot_idx on public.whatsapp_contacts (pilot_id);

create table if not exists public.whatsapp_messages (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  phone        text not null,
  pilot_id     uuid references public.pilots (id) on delete set null,
  direction    text not null,
  -- job_alert, welcome, tip, menu, answer, ai_answer, stop, start, inbound ...
  kind         text not null,
  -- Template name when one was used (only templates can cost money).
  template     text,
  -- True when Meta charges for this message (a template sent outside the free 24 hours).
  paid         boolean not null default false,
  ok           boolean not null default true,
  body         text,
  error        text,
  constraint whatsapp_messages_direction check (direction in ('in', 'out')),
  constraint whatsapp_messages_body_len check (body is null or char_length(body) <= 4000)
);

create index if not exists whatsapp_messages_created_idx on public.whatsapp_messages (created_at desc);
create index if not exists whatsapp_messages_phone_idx on public.whatsapp_messages (phone, created_at desc);

alter table public.whatsapp_contacts enable row level security;
alter table public.whatsapp_messages enable row level security;

drop policy if exists "Server manages WhatsApp contacts" on public.whatsapp_contacts;
create policy "Server manages WhatsApp contacts"
  on public.whatsapp_contacts for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

drop policy if exists "Server manages WhatsApp messages" on public.whatsapp_messages;
create policy "Server manages WhatsApp messages"
  on public.whatsapp_messages for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

revoke all on public.whatsapp_contacts, public.whatsapp_messages from anon, authenticated;
grant select, insert, update on public.whatsapp_contacts, public.whatsapp_messages to anon, authenticated;
grant all on public.whatsapp_contacts, public.whatsapp_messages to service_role;

-- The webhook marks each incoming message as handled in sent_notices, and
-- removes the mark if handling failed so Meta's retry is not skipped.
grant delete on public.sent_notices to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Check: the last row should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when to_regclass('public.whatsapp_contacts') is not null
        and to_regclass('public.whatsapp_messages') is not null then 'ok' else 'missing' end as tables,
  case when (select relrowsecurity from pg_class where oid = 'public.whatsapp_contacts'::regclass)
        and (select relrowsecurity from pg_class where oid = 'public.whatsapp_messages'::regclass)
    then 'ok' else 'OFF' end as security_rules;
