-- =============================================================================
-- Hire a Drone: low-risk quoting (4 December 2026)
--
-- 1. Half of a quote's credits come back automatically when the client has
--    not hired anyone 14 days after the quote (at most 5 refunds per pilot a
--    month; refunded credits expire after 30 days and are spent first).
--    Refunds are ordinary 'refund' rows in credit_ledger; nothing new needed.
-- 2. Pilots earn credits:
--      job_reviews:           the client rates the pilot they chose (1 to 5
--                             stars). 4 or 5 stars earns the pilot credits.
--      pilot_referral_codes:  each pilot's own invite code (/join?ref=CODE).
--      pilot_referrals:       who invited whom. The inviter earns credits when
--                             the new pilot makes their first payment.
--    Earned credits are new credit_ledger reasons 'review' and 'referral'
--    (3 credits per good review, 10 + 5 per paid invite; expire after 30 days).
--
-- Same security as the rest of the site: only the website's server (which
-- sends the app secret) can read or write these tables. The public key alone
-- sees nothing.
--
-- Run this whole file once in the Supabase SQL Editor. Safe to run again.
-- The last result row should say 'ok' in every column.
-- =============================================================================

-- New ledger reasons for earned credits.
alter table public.credit_ledger drop constraint if exists credit_ledger_reason_check;
alter table public.credit_ledger add constraint credit_ledger_reason_check
  check (reason in ('welcome', 'purchase', 'pro_monthly', 'quote', 'refund', 'admin', 'job', 'expired', 'review', 'referral'));

-- -----------------------------------------------------------------------------
-- Reviews: one per request, written by the client who chose the pilot.
-- -----------------------------------------------------------------------------
create table if not exists public.job_reviews (
  brief_id        uuid primary key references public.job_briefs (id) on delete cascade,
  created_at      timestamptz not null default now(),
  pilot_id        uuid not null references public.pilots (id) on delete cascade,
  bid_id          uuid references public.bids (id) on delete set null,
  rating          int2 not null,
  comment         text,
  -- Credits the pilot got for this review (0 when it did not qualify).
  credits_awarded int4 not null default 0,
  -- Why it earned nothing, for the admin page ('low_rating', 'monthly_limit', ...).
  no_reward_reason text,
  constraint job_reviews_rating_check check (rating between 1 and 5),
  constraint job_reviews_comment_len check (comment is null or char_length(comment) <= 1000)
);

create index if not exists job_reviews_pilot_idx on public.job_reviews (pilot_id, created_at);

-- -----------------------------------------------------------------------------
-- Referrals
-- -----------------------------------------------------------------------------
create table if not exists public.pilot_referral_codes (
  code        text primary key,
  pilot_id    uuid not null unique references public.pilots (id) on delete cascade,
  created_at  timestamptz not null default now(),
  constraint pilot_referral_codes_shape check (code ~ '^[a-z0-9]{6,16}$')
);

create table if not exists public.pilot_referrals (
  -- A pilot can only ever be invited once.
  referred_pilot_id  uuid primary key references public.pilots (id) on delete cascade,
  referrer_pilot_id  uuid not null references public.pilots (id) on delete cascade,
  created_at         timestamptz not null default now(),
  rewarded_at        timestamptz,
  credits_awarded    int4 not null default 0,
  no_reward_reason   text,
  constraint pilot_referrals_not_self check (referred_pilot_id <> referrer_pilot_id)
);

create index if not exists pilot_referrals_referrer_idx on public.pilot_referrals (referrer_pilot_id, rewarded_at);

-- -----------------------------------------------------------------------------
-- Row level security: server only, like every other private table.
-- -----------------------------------------------------------------------------
alter table public.job_reviews enable row level security;
alter table public.pilot_referral_codes enable row level security;
alter table public.pilot_referrals enable row level security;

drop policy if exists "Server manages job reviews" on public.job_reviews;
create policy "Server manages job reviews"
  on public.job_reviews for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

drop policy if exists "Server manages referral codes" on public.pilot_referral_codes;
create policy "Server manages referral codes"
  on public.pilot_referral_codes for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

drop policy if exists "Server manages referrals" on public.pilot_referrals;
create policy "Server manages referrals"
  on public.pilot_referrals for all to anon, authenticated
  using ((select private.is_app_server())) with check ((select private.is_app_server()));

revoke all on public.job_reviews, public.pilot_referral_codes, public.pilot_referrals from anon, authenticated;
grant select, insert, update on public.job_reviews, public.pilot_referral_codes, public.pilot_referrals to anon, authenticated;
grant all on public.job_reviews, public.pilot_referral_codes, public.pilot_referrals to service_role;

-- -----------------------------------------------------------------------------
-- Check: the last row should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when to_regclass('public.job_reviews') is not null then 'ok' else 'missing' end as reviews,
  case when to_regclass('public.pilot_referral_codes') is not null
        and to_regclass('public.pilot_referrals') is not null then 'ok' else 'missing' end as referrals,
  case when exists (
    select 1 from pg_constraint
    where conname = 'credit_ledger_reason_check' and pg_get_constraintdef(oid) like '%referral%'
  ) then 'ok' else 'missing' end as earned_credits,
  case when (select relrowsecurity from pg_class where oid = 'public.job_reviews'::regclass)
        and (select relrowsecurity from pg_class where oid = 'public.pilot_referral_codes'::regclass)
        and (select relrowsecurity from pg_class where oid = 'public.pilot_referrals'::regclass)
    then 'ok' else 'OFF' end as security_rules;
