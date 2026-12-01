-- Launch fixes, 1 December 2026. Paste the whole file into the Supabase SQL editor and press Run.
-- Safe to run more than once. Run it BEFORE the Stripe keys go into Vercel.

-- F11: remember which Stripe subscription is a pilot's current Pro, so a late
-- "cancelled" message about an older subscription cannot switch Pro off.
alter table public.pilots add column if not exists stripe_subscription_id text;
grant update (stripe_subscription_id) on public.pilots to anon, authenticated;

-- F34: an agreed job price keeps its pence (149.99 stays 149.99).
alter table public.job_briefs alter column credit_job_amount type numeric(12, 2);

-- F33: each reminder email is sent once, even if the daily job is retried.
create table if not exists public.sent_notices (
  key         text primary key,
  created_at  timestamptz not null default now()
);
alter table public.sent_notices enable row level security;
drop policy if exists "Server only" on public.sent_notices;
create policy "Server only" on public.sent_notices for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());
revoke all on public.sent_notices from anon, authenticated;
grant select, insert on public.sent_notices to anon, authenticated;
grant all on public.sent_notices to service_role;

-- F15: one active strike per side per case, even if two admins approve at once.
create unique index if not exists strikes_one_per_case
  on public.strikes (dispute_id, party_type)
  where revoked_at is null and dispute_id is not null;

-- Check: should list stripe_subscription_id, numeric and sent_notices.
select
  (select data_type from information_schema.columns
    where table_name = 'pilots' and column_name = 'stripe_subscription_id') as pilots_subscription_column,
  (select data_type from information_schema.columns
    where table_name = 'job_briefs' and column_name = 'credit_job_amount') as job_amount_type,
  to_regclass('public.sent_notices') as notices_table;
