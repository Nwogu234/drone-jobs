-- =============================================================================
-- Hire a Drone: client accounts (4 December 2026)
--
-- Clients (people who ask for quotes) get a free account with a dashboard of
-- their requests and the quotes pilots sent. There is no password: they sign
-- in with a private link emailed to them, so only someone who can read that
-- mailbox gets in.
--
--   client_accounts:     one row per client email address.
--   client_login_links:  emailed sign-in links. Only the SHA-256 hash of each
--                        link is stored, so a database leak cannot be used to
--                        sign in as a client.
--   job_briefs (new columns): what the client decided on each request
--                        (still open, pilot chosen, or no longer needed).
--
-- Requests are linked to an account by email address, so every request a
-- client ever sent with that email shows on their dashboard, old ones too.
--
-- Same security as the rest of the site: only the website's server (which
-- sends the app secret) can read or write these tables. The public key alone
-- sees nothing.
--
-- Run this whole file once in the Supabase SQL Editor. Safe to run again.
-- The last result row should say 'ok' in every column.
-- =============================================================================

create table if not exists public.client_accounts (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  email           text not null unique,
  name            text,
  phone           text,
  -- Raised to sign the client out on every device.
  session_version int4 not null default 1,
  last_seen_at    timestamptz,
  constraint client_accounts_email_lower check (email = lower(email)),
  constraint client_accounts_name_len check (name is null or char_length(name) <= 120),
  constraint client_accounts_phone_len check (phone is null or char_length(phone) <= 40)
);

create table if not exists public.client_login_links (
  token_sha256  text primary key,
  email         text not null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  last_used_at  timestamptz,
  constraint client_login_links_email_lower check (email = lower(email))
);

create index if not exists client_login_links_email_idx on public.client_login_links (email);
create index if not exists client_login_links_expires_idx on public.client_login_links (expires_at);

-- What the client decided on each request.
alter table public.job_briefs add column if not exists client_status text not null default 'open';
alter table public.job_briefs add column if not exists hired_bid_id uuid references public.bids (id) on delete set null;
alter table public.job_briefs add column if not exists client_decided_at timestamptz;
alter table public.job_briefs drop constraint if exists job_briefs_client_status_check;
alter table public.job_briefs add constraint job_briefs_client_status_check
  check (client_status in ('open', 'hired', 'closed'));

-- The dashboard lists a client's requests by email.
create index if not exists job_briefs_client_email_idx on public.job_briefs (client_email);

-- -----------------------------------------------------------------------------
-- Row level security: server only, like every other private table.
-- -----------------------------------------------------------------------------
alter table public.client_accounts enable row level security;
alter table public.client_login_links enable row level security;

drop policy if exists "Server manages client accounts" on public.client_accounts;
create policy "Server manages client accounts"
  on public.client_accounts for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

drop policy if exists "Server manages client login links" on public.client_login_links;
create policy "Server manages client login links"
  on public.client_login_links for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

revoke all on public.client_accounts, public.client_login_links from anon, authenticated;
grant select, insert, update, delete on public.client_accounts, public.client_login_links to anon, authenticated;
grant all on public.client_accounts, public.client_login_links to service_role;

-- The server records the client's decision. Existing policy "Server can update
-- job briefs" already limits updates to the server; this adds the columns.
grant update (client_status, hired_bid_id, client_decided_at) on public.job_briefs to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Check: the last row should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when to_regclass('public.client_accounts') is not null then 'ok' else 'missing' end as client_accounts,
  case when to_regclass('public.client_login_links') is not null then 'ok' else 'missing' end as client_login_links,
  case when exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'job_briefs' and column_name = 'client_status'
  ) then 'ok' else 'missing' end as request_status,
  case when (select relrowsecurity from pg_class where oid = 'public.client_accounts'::regclass)
        and (select relrowsecurity from pg_class where oid = 'public.client_login_links'::regclass)
    then 'ok' else 'OFF' end as security_rules;
