-- =============================================================================
-- 90 Security check (read only: changes nothing). Run after setup and after
-- every new table. Paste into Neon -> SQL Editor and press Run.
-- Every row should say "ok". Anything else: send Claude a screenshot.
-- =============================================================================

with tables as (
  select c.oid, c.relname as name
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
)
select 'Website login (app_user) exists' as check_name,
       case when exists (select 1 from pg_roles where rolname = 'app_user' and rolcanlogin) then 'ok'
            else 'MISSING: run 04-app-role.sql' end as result
union all
select 'app_user is not an all-powerful login',
       case when exists (select 1 from pg_roles r where r.rolname = 'app_user'
                         and (r.rolsuper or r.rolcreaterole or r.rolcreatedb or r.rolbypassrls
                              or exists (select 1 from pg_auth_members m join pg_roles g on g.oid = m.roleid
                                         where g.rolname = 'neon_superuser' and m.member = r.oid)))
            then 'DANGER: app_user has owner powers. Recreate it with 04-app-role.sql, not in the Neon Console'
            else 'ok' end
union all
select 'app_user cannot change or delete credit history',
       case when has_table_privilege('app_user', 'public.credit_ledger', 'UPDATE')
              or has_table_privilege('app_user', 'public.credit_ledger', 'DELETE')
              or has_table_privilege('app_user', 'public.credit_ledger', 'TRUNCATE')
            then 'DANGER: run 04-app-role.sql again' else 'ok' end
union all
select 'app_user cannot create or drop tables',
       case when has_schema_privilege('app_user', 'public', 'CREATE') then 'DANGER: run 04-app-role.sql again' else 'ok' end
union all
select 'app_user cannot delete customers',
       case when has_table_privilege('app_user', 'public.accounts', 'DELETE') then 'DANGER: run 04-app-role.sql again' else 'ok' end
union all
select 'Every table is usable by the website',
       coalesce('NOT GRANTED (run 04-app-role.sql, or add the table to it): '
                || string_agg(name, ', ') filter (where not has_table_privilege('app_user', oid, 'SELECT')), 'ok')
from tables
union all
select 'Setup tables exist',
       case when to_regclass('public.email_outbox') is not null and to_regclass('public.credit_ledger') is not null
                 and to_regclass('public.admin_users') is not null
            then 'ok' else 'MISSING: run 01, 02 and 03' end;
