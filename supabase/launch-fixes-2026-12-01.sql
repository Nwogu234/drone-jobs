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

-- F13: emails that fail (Resend down) wait here and the daily job sends them again.
create table if not exists public.email_outbox (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  to_email    text not null,
  subject     text not null,
  html        text not null,
  text        text not null,
  reply_to    text,
  attempts    int4 not null default 1,
  last_error  text,
  sent_at     timestamptz
);
create index if not exists email_outbox_pending_idx on public.email_outbox (created_at) where sent_at is null;
alter table public.email_outbox enable row level security;
drop policy if exists "Server only" on public.email_outbox;
create policy "Server only" on public.email_outbox for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());
revoke all on public.email_outbox from anon, authenticated;
grant select, insert, update on public.email_outbox to anon, authenticated;
grant all on public.email_outbox to service_role;

-- F20: an unsubscribe that Instantly refused is retried daily until it sticks.
create table if not exists public.instantly_block_queue (
  email       text primary key,
  created_at  timestamptz not null default now(),
  attempts    int4 not null default 1,
  last_error  text
);
alter table public.instantly_block_queue enable row level security;
drop policy if exists "Server only" on public.instantly_block_queue;
create policy "Server only" on public.instantly_block_queue for all to anon, authenticated
  using (private.is_app_server()) with check (private.is_app_server());
revoke all on public.instantly_block_queue from anon, authenticated;
grant select, insert, update, delete on public.instantly_block_queue to anon, authenticated;
grant all on public.instantly_block_queue to service_role;

-- F24: when a job-rescue email was actually sent, so the 7-day gap and the
-- per-job cap count from the real send time.
alter table public.job_rescues add column if not exists sent_at timestamptz;
update public.job_rescues set sent_at = created_at where sent_at is null and status in ('sent', 'claimed');
-- F25: rows for businesses that cannot be emailed keep no contact details.
update public.job_rescues set email = null, phone = null, website = null where status = 'blocked';

-- F36: one sign-in and AI limit shared by every server instance.
create table if not exists private.rate_limits (
  key       text primary key,
  count     int4 not null,
  reset_at  timestamptz not null
);
create or replace function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  hits int;
begin
  if not private.is_app_server() then
    return false;
  end if;
  insert into private.rate_limits as r (key, count, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update set
    count = case when r.reset_at < now() then 1 else r.count + 1 end,
    reset_at = case when r.reset_at < now() then now() + make_interval(secs => p_window_seconds) else r.reset_at end
  returning count into hits;
  delete from private.rate_limits where reset_at < now() - interval '1 day';
  return hits <= p_max;
end;
$$;
revoke all on function public.hit_rate_limit(text, int, int) from public;
grant execute on function public.hit_rate_limit(text, int, int) to anon, authenticated;

-- F40: asking for a new pilot desk link no longer breaks the old one until the new one is opened.
alter table public.pilot_access add column if not exists pending_sha256 text unique;
alter table public.pilot_access add column if not exists pending_created_at timestamptz;

-- Manus 49: pilots can switch job alert emails off with one click.
alter table public.pilots add column if not exists email_alerts_off_at timestamptz;
grant update (email_alerts_off_at) on public.pilots to anon, authenticated;

-- Manus 10: a pilot can cap their automatic quotes per week.
alter table public.pilots add column if not exists auto_bid_weekly_cap int4;
grant update (auto_bid_weekly_cap) on public.pilots to anon, authenticated;
