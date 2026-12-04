-- =============================================================================
-- 90 Security check (read only: changes nothing). Run any time, and always
-- after adding a table. Paste into Supabase -> SQL Editor and press Run.
--
-- Every row should say "ok". Anything else: tell Claude the row's name.
-- This is the check that caught Hire a Drone's worst bug (F01): a table the
-- public key could write to.
-- =============================================================================

with public_tables as (
  select c.relname as name, c.relrowsecurity as rls_on
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
),
anon_writes as (
  select distinct table_name
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon' and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
),
open_policies as (
  -- A policy that lets the public key in without the server check.
  select tablename, policyname
  from pg_policies
  where schemaname = 'public'
    and 'anon' = any (roles)
    and coalesce(qual, 'true') not like '%is_server%'
    and coalesce(qual, 'true') not like '%is_app_server%'
    and coalesce(with_check, qual, 'true') not like '%is_server%'
    and coalesce(with_check, qual, 'true') not like '%is_app_server%'
    and cmd <> 'SELECT'
)
select 'Row level security on every table' as check_name,
       coalesce('MISSING on: ' || string_agg(name, ', '), 'ok') as result
from public_tables where not rls_on
union all
select 'No open write rules for the public key',
       coalesce('OPEN: ' || string_agg(tablename || ' (' || policyname || ')', ', '), 'ok')
from open_policies
union all
select 'App secret is set',
       case when exists (select 1 from private.app_config where key = 'server_secret_sha256'
                         and value <> encode(sha256(convert_to('PASTE-YOUR-' || 'SECRET-HERE', 'utf8')), 'hex'))
            then 'ok' else 'MISSING: run 02-set-app-secret.sql' end
union all
select 'Foundation tables exist',
       case when to_regclass('public.email_outbox') is not null and to_regclass('public.email_suppressions') is not null
                 and to_regprocedure('public.hit_rate_limit(text,integer,integer)') is not null
            then 'ok' else 'MISSING: run 01-foundation.sql' end
union all
select 'Tables the public key can write to (should all be server-checked above)',
       coalesce(string_agg(table_name, ', '), 'none') from anon_writes;
