-- =============================================================================
-- 04 The website's own database login (app_user). Run after 01, 02 and 03,
-- and again after any file that adds a table. Safe to run more than once.
--
-- Why: Neon's default login (neondb_owner) can do anything, including delete
-- every table. The website must never use it. app_user can only do what the
-- site needs: read and add rows, update a few, and NEVER delete or rewrite
-- the credit ledger, drop tables or create new ones. If the website's
-- connection string ever leaked, the damage is limited to that.
--
-- Before pressing Run: replace PASTE-A-NEW-PASSWORD below with a fresh
-- 48-character random password (ask Claude for one, or use
-- https://www.random.org/strings/ with letters and digits). Neon requires a
-- strong password. You will paste the same password into the connection
-- string in Vercel (PLAYBOOK step 3), so keep it until then, then delete it.
-- =============================================================================

do $$
declare
  v_password text := 'PASTE-A-NEW-PASSWORD';
begin
  if v_password = 'PASTE-A-NEW-' || 'PASSWORD' or length(v_password) < 24 then
    raise exception 'Replace PASTE-A-NEW-PASSWORD with a 48-character random password first.';
  end if;
  if exists (select 1 from pg_roles where rolname = 'app_user') then
    execute format('alter role app_user with login password %L', v_password);
  else
    execute format('create role app_user with login password %L', v_password);
  end if;
  execute format('grant connect on database %I to app_user', current_database());
end $$;

-- Nobody but the owner may create tables or functions.
revoke create on schema public from public;
grant usage on schema public to app_user;

-- Start from nothing, then grant only what each table needs.
revoke all on all tables in schema public from app_user;
revoke all on all functions in schema public from app_user;

grant select, insert, update, delete on public.rate_limits       to app_user;  -- old windows are cleared
grant select, insert, update         on public.email_outbox      to app_user;
grant select, insert                 on public.sent_notices      to app_user;
grant select, insert, update         on public.email_suppressions to app_user;
grant select, insert, update         on public.accounts          to app_user;  -- no delete: customers are removed by hand
grant select, insert                 on public.credit_ledger     to app_user;  -- add-only: history is never rewritten
grant select, insert                 on public.stripe_events     to app_user;
grant select, insert, update         on public.admin_users       to app_user;

grant execute on function public.hit_rate_limit(text, int, int) to app_user;
grant execute on function public.spend_credits(uuid, int4, text, text) to app_user;

-- Should show one row: app_user | can_log_in = true | superuser = false
select rolname, rolcanlogin as can_log_in, rolsuper as superuser
from pg_roles where rolname = 'app_user';
