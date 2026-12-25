-- =============================================================================
-- A/B test of the first email to pilots (src/lib/email-test.ts).
-- Safe to run more than once.
--
-- One row per pilot in the test: which version they were given, which found job
-- was near them, when the first email went out and whether they claimed.
-- The row stays when an unclaimed draft is deleted, without saying whose it was.
-- =============================================================================

create table if not exists public.email_tests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  prospect_id uuid references public.prospects (id) on delete set null,
  -- 'a': claim your profile. 'b': a job near you first.
  version text not null check (version in ('a', 'b')),
  -- 'us' has its own campaigns (US hours); 'other' is everywhere else.
  region text not null check (region in ('us', 'other')),
  lead_id text not null,
  sent_at timestamptz,
  claimed_at timestamptz
);
create unique index if not exists email_tests_prospect on public.email_tests (prospect_id) where prospect_id is not null;

alter table public.email_tests enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'email_tests' and policyname = 'Server only') then
    create policy "Server only" on public.email_tests for all to anon, authenticated
      using ((select private.is_app_server())) with check ((select private.is_app_server()));
  end if;
end;
$$;
revoke all on public.email_tests from anon, authenticated;
grant select, insert, update, delete on public.email_tests to anon, authenticated;
grant all on public.email_tests to service_role;

select case when (select relrowsecurity from pg_class where oid = 'public.email_tests'::regclass) then 'ok' else 'OFF' end as security_rules;
