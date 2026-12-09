-- =============================================================================
-- Hire a Drone: Supabase schema
-- Run this whole file once in the Supabase SQL Editor (Dashboard -> SQL Editor).
-- It is safe to re-run: every statement is idempotent.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- pilots
-- -----------------------------------------------------------------------------
create table if not exists public.pilots (
  id                        uuid primary key default gen_random_uuid(),
  created_at                timestamptz not null default now(),
  country_code              text not null,
  business_name             text not null,
  contact_name              text not null,
  email                     text not null unique,
  whatsapp_phone            text,
  city                      text not null,
  postal_code               text not null,
  latitude                  float8 not null,
  longitude                 float8 not null,
  travel_radius_km          int4 default 50,
  regulator_license_id      text not null,
  certification_level       text not null,
  has_commercial_insurance  boolean default true,
  specialties               text[] not null,
  drone_models              text,
  portfolio_url             text,
  is_verified               boolean default true, -- auto-verified for MVP launch
  is_pro                    boolean default false,
  constraint pilots_country_code_check
    check (country_code in ('uk','ca','au','ie','ae','za','de','ng','us')),
  constraint pilots_travel_radius_check
    check (travel_radius_km is null or (travel_radius_km between 1 and 2000)),
  constraint pilots_latitude_check check (latitude between -90 and 90),
  constraint pilots_longitude_check check (longitude between -180 and 180)
);

create index if not exists pilots_country_code_idx on public.pilots (country_code);
create index if not exists pilots_verified_idx on public.pilots (is_verified);
create index if not exists pilots_specialties_idx on public.pilots using gin (specialties);
create index if not exists pilots_created_at_idx on public.pilots (created_at desc);

-- -----------------------------------------------------------------------------
-- job_briefs
-- -----------------------------------------------------------------------------
create table if not exists public.job_briefs (
  id                  uuid primary key default gen_random_uuid(),
  created_at          timestamptz not null default now(),
  country_code        text not null,
  client_name         text not null,
  client_email        text not null,
  client_phone        text,
  job_location_query  text not null,
  -- Null only when a brief from outside the launch markets could not be geocoded.
  latitude            float8,
  longitude           float8,
  service_slug        text not null,
  urgency             text not null,
  project_details     text,
  matched_pilot_ids   uuid[],
  -- Launch markets use the codes above; any other country is stored as its
  -- lowercase ISO 3166-1 alpha-2 code and handled by hand.
  constraint job_briefs_country_code_check
    check (country_code ~ '^[a-z]{2}$')
);

-- Set when the client described the job in their own words instead of picking
-- a listed service. service_slug then holds the listed service the job
-- plainly is, or 'custom' when it is not one of ours.
alter table public.job_briefs add column if not exists custom_title text;

create index if not exists job_briefs_created_at_idx on public.job_briefs (created_at desc);
create index if not exists job_briefs_country_code_idx on public.job_briefs (country_code);

-- -----------------------------------------------------------------------------
-- Server identity
-- The website's server reads private data (pilot contact details, job briefs)
-- in one of two ways:
--   1. With SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS entirely, or
--   2. With the public key plus an `x-app-secret` request header. The SHA-256
--      hash of that secret is stored in private.app_config, so the secret
--      itself never lives in the database. Set it with:
--        insert into private.app_config (key, value)
--        values ('server_secret_sha256', encode(sha256(convert_to('<secret>', 'utf8')), 'hex'))
--        on conflict (key) do update set value = excluded.value;
-- -----------------------------------------------------------------------------
create schema if not exists private;

create table if not exists private.app_config (
  key   text primary key,
  value text not null
);

revoke all on private.app_config from anon, authenticated;
grant usage on schema private to anon, authenticated;

create or replace function private.is_app_server()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.app_config c
    where c.key = 'server_secret_sha256'
      and c.value = encode(
        sha256(
          convert_to(
            coalesce(
              nullif(current_setting('request.headers', true), '')::json ->> 'x-app-secret',
              ''
            ),
            'utf8'
          )
        ),
        'hex'
      )
  );
$$;

revoke all on function private.is_app_server() from public;
grant execute on function private.is_app_server() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
--   pilots:     inserted by the server only (the signup form posts to our API);
--               full rows readable by the server only
--   job_briefs: inserted by the server only (the quote form posts to our API);
--               readable by the server / admin only
--   pilot_directory: public view of verified pilots without contact details
-- -----------------------------------------------------------------------------
alter table public.pilots enable row level security;
alter table public.job_briefs enable row level security;

drop policy if exists "Public can register as a pilot" on public.pilots;
create policy "Public can register as a pilot"
  on public.pilots
  for insert
  to anon, authenticated
  -- Only our server (which sends the app secret header) may insert. The public
  -- key alone must not be able to create a pilot with paid fields filled in.
  with check ((select private.is_app_server()));

drop policy if exists "Public can read verified pilots" on public.pilots;
drop policy if exists "Server can read pilots" on public.pilots;
create policy "Server can read pilots"
  on public.pilots
  for select
  to anon, authenticated
  using (private.is_app_server());

drop policy if exists "Public can submit a job brief" on public.job_briefs;
create policy "Public can submit a job brief"
  on public.job_briefs
  for insert
  to anon, authenticated
  with check ((select private.is_app_server()));

drop policy if exists "Server can read job briefs" on public.job_briefs;
create policy "Server can read job briefs"
  on public.job_briefs
  for select
  to anon, authenticated
  using (private.is_app_server());

revoke all on public.pilots from anon, authenticated;
revoke all on public.job_briefs from anon, authenticated;
grant select, insert on public.pilots to anon, authenticated;
grant select, insert on public.job_briefs to anon, authenticated;

grant all on public.pilots to service_role;
grant all on public.job_briefs to service_role;

-- -----------------------------------------------------------------------------
-- Public directory
-- Verified pilot profiles without private contact details (email, WhatsApp
-- number, contact name, postal code, licence number). This is what the public
-- /pilots page reads. The view runs with its owner's rights on purpose, so the
-- public can read these columns without being able to read the pilots table.
-- -----------------------------------------------------------------------------
create or replace view public.pilot_directory as
  select
    id,
    created_at,
    country_code,
    business_name,
    city,
    travel_radius_km,
    certification_level,
    has_commercial_insurance,
    specialties,
    drone_models,
    portfolio_url,
    is_verified,
    is_pro
  from public.pilots
  where is_verified = true
    -- Outside testers' pilots (src/config/test-data.ts) never show to the public.
    and upper(btrim(business_name)) not like 'TEST MANUS%';

revoke all on public.pilot_directory from anon, authenticated;
grant select on public.pilot_directory to anon, authenticated, service_role;

-- =============================================================================
-- Automatic bids
--   pilot_access:    one private link per pilot. Only the SHA-256 hash of the
--                    link's token is stored, so a database leak cannot be used
--                    to open a pilot's settings.
--   pilot_bid_rules: a pilot's standing quote per service. When a client sends
--                    a brief that fits a rule, a bid is created straight away.
--   bids:            quotes on a brief, shown to the client on the dispatch
--                    screen and in /admin.
-- All three tables are read and written by the website's server only.
-- =============================================================================
create table if not exists public.pilot_access (
  pilot_id      uuid primary key references public.pilots (id) on delete cascade,
  token_sha256  text not null unique,
  created_at    timestamptz not null default now()
);

create table if not exists public.pilot_bid_rules (
  pilot_id         uuid not null references public.pilots (id) on delete cascade,
  service_slug     text not null,
  is_active        boolean not null default true,
  price_from       int4 not null,
  price_to         int4,
  -- Null means "use the pilot's travel radius".
  max_distance_km  int4,
  urgencies        text[] not null default array['asap','this-week','two-weeks','this-month','flexible'],
  message          text,
  updated_at       timestamptz not null default now(),
  primary key (pilot_id, service_slug),
  constraint pilot_bid_rules_price_check
    check (price_from >= 0 and (price_to is null or price_to >= price_from)),
  constraint pilot_bid_rules_distance_check
    check (max_distance_km is null or (max_distance_km between 1 and 2000)),
  constraint pilot_bid_rules_message_check
    check (message is null or char_length(message) <= 600)
);

create index if not exists pilot_bid_rules_service_idx
  on public.pilot_bid_rules (service_slug) where is_active;

create table if not exists public.bids (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  brief_id      uuid not null references public.job_briefs (id) on delete cascade,
  pilot_id      uuid not null references public.pilots (id) on delete cascade,
  source        text not null default 'auto',
  price_from    int4 not null,
  price_to      int4,
  currency      text not null,
  message       text,
  distance_km   float8,
  unique (brief_id, pilot_id),
  constraint bids_source_check check (source in ('auto', 'manual'))
);

create index if not exists bids_brief_idx on public.bids (brief_id);
create index if not exists bids_pilot_idx on public.bids (pilot_id);

alter table public.pilot_access enable row level security;
alter table public.pilot_bid_rules enable row level security;
alter table public.bids enable row level security;

drop policy if exists "Server manages pilot access" on public.pilot_access;
create policy "Server manages pilot access"
  on public.pilot_access for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

drop policy if exists "Server manages bid rules" on public.pilot_bid_rules;
create policy "Server manages bid rules"
  on public.pilot_bid_rules for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

drop policy if exists "Server manages bids" on public.bids;
create policy "Server manages bids"
  on public.bids for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

revoke all on public.pilot_access, public.pilot_bid_rules, public.bids from anon, authenticated;
grant select, insert, update, delete
  on public.pilot_access, public.pilot_bid_rules, public.bids to anon, authenticated;
grant all on public.pilot_access, public.pilot_bid_rules, public.bids to service_role;

-- =============================================================================
-- Credits
--   Pilots spend credits to quote on a job (which also shows them the client's
--   contact details). Every change to a balance is a row in credit_ledger, so
--   the balance is the sum of a pilot's rows and nothing is ever overwritten.
--   place_quote() spends credits and saves the quote in one locked step, so a
--   pilot cannot overspend and a job never takes more quotes than allowed.
-- =============================================================================
alter table public.pilots add column if not exists whatsapp_opt_in boolean not null default false;
alter table public.pilots add column if not exists whatsapp_opt_in_at timestamptz;
alter table public.pilots add column if not exists stripe_customer_id text;

create table if not exists public.credit_ledger (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  pilot_id      uuid not null references public.pilots (id) on delete cascade,
  delta         int4 not null,
  reason        text not null,
  brief_id      uuid references public.job_briefs (id) on delete set null,
  -- Stripe session / invoice id, or "refund:<ledger id>". Unique, so a payment
  -- or refund can never be counted twice.
  external_ref  text unique,
  note          text,
  constraint credit_ledger_delta_check check (delta <> 0),
  constraint credit_ledger_reason_check
    check (reason in ('welcome', 'purchase', 'pro_monthly', 'quote', 'refund', 'admin', 'job'))
);

create index if not exists credit_ledger_pilot_idx on public.credit_ledger (pilot_id);
create index if not exists credit_ledger_brief_idx on public.credit_ledger (brief_id);

alter table public.bids add column if not exists credits_spent int4 not null default 0;

alter table public.credit_ledger enable row level security;

drop policy if exists "Server manages credits" on public.credit_ledger;
create policy "Server manages credits"
  on public.credit_ledger for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

revoke all on public.credit_ledger from anon, authenticated;
grant select, insert on public.credit_ledger to anon, authenticated;
grant all on public.credit_ledger to service_role;

-- The server updates a pilot's Pro status, WhatsApp choice and Stripe customer.
drop policy if exists "Server can update pilots" on public.pilots;
create policy "Server can update pilots"
  on public.pilots for update to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());
grant update (is_pro, whatsapp_phone, whatsapp_opt_in, whatsapp_opt_in_at, stripe_customer_id)
  on public.pilots to anon, authenticated;

-- Spends a pilot's credits and saves their quote in one step.
-- Returns 'ok', 'duplicate' (already quoted), 'full' (job has p_max quotes)
-- or 'insufficient' (not enough credits). Runs with the caller's rights, so
-- the row level security above still applies.
create or replace function public.place_quote(
  p_brief       uuid,
  p_pilot       uuid,
  p_cost        int4,
  p_price_from  int4,
  p_price_to    int4,
  p_currency    text,
  p_message     text,
  p_distance    float8,
  p_source      text,
  p_max         int4
)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_balance int4;
begin
  if not private.is_app_server() then
    raise exception 'not allowed';
  end if;
  perform pg_advisory_xact_lock(hashtext('brief:' || p_brief::text));
  perform pg_advisory_xact_lock(hashtext('pilot:' || p_pilot::text));

  if exists (select 1 from public.bids where brief_id = p_brief and pilot_id = p_pilot) then
    return 'duplicate';
  end if;
  if (select count(*) from public.bids where brief_id = p_brief) >= p_max then
    return 'full';
  end if;
  select coalesce(sum(delta), 0) into v_balance from public.credit_ledger where pilot_id = p_pilot;
  if v_balance < p_cost then
    return 'insufficient';
  end if;

  insert into public.bids
    (brief_id, pilot_id, source, price_from, price_to, currency, message, distance_km, credits_spent)
  values
    (p_brief, p_pilot, p_source, p_price_from, p_price_to, p_currency, p_message, p_distance, p_cost);
  if p_cost > 0 then
    insert into public.credit_ledger (pilot_id, delta, reason, brief_id)
    values (p_pilot, -p_cost, 'quote', p_brief);
  end if;
  return 'ok';
end;
$$;

revoke all on function public.place_quote(uuid, uuid, int4, int4, int4, text, text, float8, text, int4) from public;
grant execute on function public.place_quote(uuid, uuid, int4, int4, int4, text, text, float8, text, int4)
  to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Browser push subscriptions: one row per pilot device that said yes to
-- instant job alerts. Removed automatically when the browser reports it gone.
-- -----------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  pilot_id    uuid not null references public.pilots (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null
);

create index if not exists push_subscriptions_pilot_idx on public.push_subscriptions (pilot_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Server manages push subscriptions" on public.push_subscriptions;
create policy "Server manages push subscriptions"
  on public.push_subscriptions for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());

revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to anon, authenticated;
grant all on public.push_subscriptions to service_role;

-- =============================================================================
-- Job for credits
--   A pilot can turn a job they won into credits: the client pays the company
--   for that job (the pilot is still the service provider; the company collects
--   the fee as their payment agent) and the pilot gets credits for it, with a
--   bonus. Admin can also ask a pilot for a free redo for an unhappy client,
--   paid to the pilot in credits once done.
-- =============================================================================
alter table public.job_briefs add column if not exists credit_job_pilot_id uuid references public.pilots (id) on delete set null;
alter table public.job_briefs add column if not exists credit_job_kind text;
alter table public.job_briefs add column if not exists credit_job_status text;
alter table public.job_briefs add column if not exists credit_job_amount int4;
alter table public.job_briefs add column if not exists credit_job_credits int4;
alter table public.job_briefs add column if not exists credit_job_paid_at timestamptz;
alter table public.job_briefs drop constraint if exists job_briefs_credit_job_kind_check;
alter table public.job_briefs add constraint job_briefs_credit_job_kind_check
  check (credit_job_kind is null or credit_job_kind in ('collect', 'redo', 'free'));
alter table public.job_briefs drop constraint if exists job_briefs_credit_job_status_check;
alter table public.job_briefs add constraint job_briefs_credit_job_status_check
  check (credit_job_status is null or credit_job_status in ('open', 'awaiting_payment', 'paid', 'assigned', 'done', 'cancelled'));

create index if not exists job_briefs_credit_job_idx on public.job_briefs (credit_job_pilot_id);

alter table public.credit_ledger drop constraint if exists credit_ledger_reason_check;
alter table public.credit_ledger add constraint credit_ledger_reason_check
  check (reason in ('welcome', 'purchase', 'pro_monthly', 'quote', 'refund', 'admin', 'job', 'expired'));

drop policy if exists "Server can update job briefs" on public.job_briefs;
create policy "Server can update job briefs"
  on public.job_briefs for update to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());
grant update (credit_job_pilot_id, credit_job_kind, credit_job_status, credit_job_amount, credit_job_credits, credit_job_paid_at)
  on public.job_briefs to anon, authenticated;

-- =============================================================================
-- Expiring job credits
--   Credits earned from a job (Job for credits, free redo) last 4 months from
--   the day they are added. Spends use the soonest-expiring credits first.
--   Whatever is left on the expiry date is taken off with an 'expired' row,
--   so the balance is still the sum of a pilot's rows.
-- =============================================================================
alter table public.credit_ledger add column if not exists expires_at timestamptz;
create index if not exists credit_ledger_expires_idx on public.credit_ledger (expires_at)
  where expires_at is not null;

alter table public.credit_ledger drop constraint if exists credit_ledger_reason_check;
alter table public.credit_ledger add constraint credit_ledger_reason_check
  check (reason in ('welcome', 'purchase', 'pro_monthly', 'quote', 'refund', 'admin', 'job', 'expired'));

-- =============================================================================
-- Free jobs for credits
--   Admin can offer a job (usually a custom one) to the pilots it was sent to
--   as "free for credits": the client pays nothing, the first pilot to take it
--   does it and gets credits once an admin marks it done.
-- =============================================================================
alter table public.job_briefs drop constraint if exists job_briefs_credit_job_kind_check;
alter table public.job_briefs add constraint job_briefs_credit_job_kind_check
  check (credit_job_kind is null or credit_job_kind in ('collect', 'redo', 'free'));
alter table public.job_briefs drop constraint if exists job_briefs_credit_job_status_check;
alter table public.job_briefs add constraint job_briefs_credit_job_status_check
  check (credit_job_status is null or credit_job_status in ('open', 'awaiting_payment', 'paid', 'assigned', 'done', 'cancelled'));

-- =============================================================================
-- Founders' launch deal
--   4 months of Pro Verified for the price of one month, paid once. Each pilot
--   can take it within 7 days of their first job alert (one fixed deadline,
--   never reset). Credits for months 2-4 are added by the daily cron.
-- =============================================================================
alter table public.pilots add column if not exists launch_offer_starts_at timestamptz;
alter table public.pilots add column if not exists launch_offer_used_at timestamptz;
alter table public.pilots add column if not exists pro_until timestamptz;
grant update (launch_offer_starts_at, launch_offer_used_at, pro_until) on public.pilots to anon, authenticated;
