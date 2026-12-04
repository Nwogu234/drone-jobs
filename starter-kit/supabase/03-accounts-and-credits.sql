-- =============================================================================
-- 03 Accounts, credits and subscriptions. Run after 01 and 02. Safe to re-run.
--
--   accounts       one row per paying customer (on Hire a Drone: a pilot)
--   credit_ledger  every credit added or spent, never overwritten; the
--                  balance is the sum. external_ref is unique, so a Stripe
--                  payment can never be counted twice.
--   spend_credits  spends in one locked step: no overspending on double clicks
--   stripe_events  every Stripe event id we processed (audit + replay guard)
--
-- Rename "accounts" only if you also rename it in src/ (search for "accounts").
-- =============================================================================

create table if not exists public.accounts (
  id                      uuid primary key default gen_random_uuid(),
  created_at              timestamptz not null default now(),
  email                   text not null,
  name                    text not null,
  is_pro                  boolean not null default false,
  stripe_customer_id      text,
  -- The current subscription only, so a late "cancelled" message about an
  -- older subscription cannot switch a newer one off.
  stripe_subscription_id  text,
  is_test                 boolean not null default false
);
create unique index if not exists accounts_email_key on public.accounts (lower(email));

alter table public.accounts enable row level security;
drop policy if exists "Server only" on public.accounts;
create policy "Server only" on public.accounts for all to anon, authenticated
  using (private.is_server()) with check (private.is_server());
revoke all on public.accounts from anon, authenticated;
grant select, insert, update on public.accounts to anon, authenticated;
grant all on public.accounts to service_role;

create table if not exists public.credit_ledger (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  account_id    uuid not null references public.accounts (id) on delete cascade,
  delta         int4 not null,
  reason        text not null,
  external_ref  text unique,
  note          text,
  -- Only free grants expire; bought credits keep this empty.
  expires_at    timestamptz,
  constraint credit_ledger_delta_check check (delta <> 0),
  constraint credit_ledger_reason_check
    check (reason in ('welcome', 'purchase', 'subscription', 'spend', 'refund', 'admin', 'earned', 'expired'))
);
create index if not exists credit_ledger_account_idx on public.credit_ledger (account_id);
create index if not exists credit_ledger_expires_idx on public.credit_ledger (expires_at) where expires_at is not null;

alter table public.credit_ledger enable row level security;
drop policy if exists "Server only" on public.credit_ledger;
create policy "Server only" on public.credit_ledger for all to anon, authenticated
  using (private.is_server()) with check (private.is_server());
-- No update or delete for anyone but the service role: history is never rewritten.
revoke all on public.credit_ledger from anon, authenticated;
grant select, insert on public.credit_ledger to anon, authenticated;
grant all on public.credit_ledger to service_role;

create or replace function public.credit_balance(p_account uuid)
returns int4
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not private.is_server() then
    raise exception 'not allowed';
  end if;
  return (select coalesce(sum(delta), 0)::int4 from public.credit_ledger where account_id = p_account);
end;
$$;
revoke all on function public.credit_balance(uuid) from public;
grant execute on function public.credit_balance(uuid) to anon, authenticated, service_role;

-- Returns 'ok', 'insufficient' or 'duplicate' (this reference was already paid for).
create or replace function public.spend_credits(p_account uuid, p_cost int4, p_ref text, p_note text default null)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_balance int4;
begin
  if not private.is_server() then
    raise exception 'not allowed';
  end if;
  if p_cost <= 0 then
    raise exception 'cost must be positive';
  end if;
  perform pg_advisory_xact_lock(hashtext('credits:' || p_account::text));
  if exists (select 1 from public.credit_ledger where external_ref = 'spend:' || p_ref) then
    return 'duplicate';
  end if;
  select coalesce(sum(delta), 0) into v_balance from public.credit_ledger where account_id = p_account;
  if v_balance < p_cost then
    return 'insufficient';
  end if;
  insert into public.credit_ledger (account_id, delta, reason, external_ref, note)
  values (p_account, -p_cost, 'spend', 'spend:' || p_ref, p_note);
  return 'ok';
end;
$$;
revoke all on function public.spend_credits(uuid, int4, text, text) from public;
grant execute on function public.spend_credits(uuid, int4, text, text) to anon, authenticated, service_role;

create table if not exists public.stripe_events (
  id           text primary key,   -- Stripe's evt_... id
  created_at   timestamptz not null default now(),
  type         text not null,
  livemode     boolean
);
alter table public.stripe_events enable row level security;
drop policy if exists "Server only" on public.stripe_events;
create policy "Server only" on public.stripe_events for all to anon, authenticated
  using (private.is_server()) with check (private.is_server());
revoke all on public.stripe_events from anon, authenticated;
grant select, insert on public.stripe_events to anon, authenticated;
grant all on public.stripe_events to service_role;
