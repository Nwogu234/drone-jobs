-- =============================================================================
-- Activity log + AI Worker role. Safe to run more than once.
--
-- 1. public.activity_log: who added, changed or removed what, and when. Triggers
--    write it, so a change is recorded however it was made (site, daily job or
--    straight in the database).
-- 2. Contact details, passwords and private links are never copied into the log.
--    It only says that they changed.
-- 3. The site can read the log and add "reported" entries (messages sent on other
--    websites). It has no right to change or delete an entry.
-- 4. A failure to log never blocks the change itself: it is raised as a warning.
-- 5. admin_users accepts the new role 'ai_worker'.
-- =============================================================================

alter table public.admin_users drop constraint if exists admin_users_role_check;
alter table public.admin_users
  add constraint admin_users_role_check check (role in ('management', 'worker', 'ai_worker'));

create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  -- owner, admin, pilot, client, system, visitor, database
  actor_type text not null,
  actor_id text,
  actor_name text not null,
  action text not null check (action in ('created', 'changed', 'removed', 'signed_in', 'reported')),
  -- The table the item is in, or 'message' for reported entries.
  item_type text not null,
  item_id text,
  item_label text,
  -- For "everything about this job" and "everything about this pilot".
  job_id text,
  pilot_id text,
  -- {"field": {"before": ..., "after": ...}} or {"field": {"hidden": true}}
  changes jsonb not null default '{}'::jsonb
);

create index if not exists activity_log_at_idx on public.activity_log (at desc);
create index if not exists activity_log_actor_idx on public.activity_log (actor_type, actor_id, id desc);
create index if not exists activity_log_item_idx on public.activity_log (item_id, id desc);
create index if not exists activity_log_job_idx on public.activity_log (job_id, id desc) where job_id is not null;
create index if not exists activity_log_pilot_idx on public.activity_log (pilot_id, id desc) where pilot_id is not null;

alter table public.activity_log enable row level security;

drop policy if exists "Server reads the activity log" on public.activity_log;
create policy "Server reads the activity log"
  on public.activity_log for select to anon, authenticated
  using ((select private.is_app_server()));

drop policy if exists "Server adds reported entries" on public.activity_log;
create policy "Server adds reported entries"
  on public.activity_log for insert to anon, authenticated
  with check ((select private.is_app_server()) and action = 'reported' and item_type = 'message');

revoke all on public.activity_log from public, anon, authenticated, service_role;
grant select, insert on public.activity_log to anon, authenticated, service_role;

-- Takes emails and phone numbers out of free text, and shortens it.
create or replace function private.log_clean(value jsonb, free_text boolean)
returns jsonb
language plpgsql
immutable
set search_path to ''
as $$
declare
  t text;
begin
  if value is null or jsonb_typeof(value) in ('null', 'number', 'boolean') then
    return value;
  end if;
  t := case when jsonb_typeof(value) = 'string' then value #>> '{}' else value::text end;
  t := regexp_replace(t, '[^\s@"<>,;:()]+@[^\s@"<>,;:()]+\.[^\s@"<>,;:()]+', '[email hidden]', 'g');
  if free_text then
    t := regexp_replace(t, '\+?\(?\d[\d\s().-]{7,}\d', '[number hidden]', 'g');
  end if;
  if length(t) > 300 then
    t := left(t, 300) || '…';
  end if;
  return to_jsonb(t);
end;
$$;

-- Trigger arguments: id column, label columns (comma separated), job column, pilot column. '' for none.
create or replace function private.log_activity()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  hidden constant text[] := array[
    'email', 'client_email', 'business_email', 'to_email', 'sent_to', 'phone', 'client_phone', 'whatsapp_phone',
    'contact_name', 'client_name', 'poster_name', 'author', 'postal_code', 'latitude', 'longitude',
    'job_location_query', 'regulator_license_id', 'password_hash', 'token_sha256', 'pending_sha256', 'link_key',
    'stripe_customer_id', 'stripe_subscription_id', 'external_ref', 'email_source_url',
    'claimant_statement', 'respondent_statement', 'claimant_rundown', 'respondent_rundown', 'appeal_text',
    'ai_draft', 'ai_error', 'gallery_request_note', 'value'
  ];
  noise constant text[] := array[
    'id', 'created_at', 'updated_at', 'found_at', 'last_seen_at', 'last_login_at', 'last_run_at', 'state',
    'session_version', 'pending_created_at', 'last_checked_at', 'last_check', 'attempts', 'last_error', 'bytes'
  ];
  free_text constant text[] := array[
    'project_details', 'custom_title', 'title', 'body', 'draft_reply', 'reason', 'notes', 'note', 'message',
    'comment', 'summary', 'caption', 'answers', 'review', 'needed', 'timing', 'pay', 'drone_models', 'business_name'
  ];
  old_row jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  new_row jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  item jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  headers jsonb;
  actor jsonb;
  changes jsonb := '{}'::jsonb;
  field text;
  label text;
  act text := case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'changed' else 'removed' end;
  a_type text := 'database';
  a_id text;
  a_name text := 'Changed directly in the database';
begin
  for field in select k from jsonb_object_keys(old_row || new_row) k order by k loop
    continue when field = any (noise);
    continue when (old_row -> field) is not distinct from (new_row -> field);
    -- Adding or removing a row: leave out the empty fields.
    continue when tg_op <> 'UPDATE' and coalesce(item -> field, 'null'::jsonb) in ('null'::jsonb, '""'::jsonb, '[]'::jsonb, '{}'::jsonb);
    if field = any (hidden) then
      changes := changes || jsonb_build_object(field, jsonb_build_object('hidden', true));
    else
      changes := changes || jsonb_build_object(field, jsonb_strip_nulls(jsonb_build_object(
        'before', private.log_clean(old_row -> field, field = any (free_text)),
        'after', private.log_clean(new_row -> field, field = any (free_text))
      )));
    end if;
  end loop;

  -- Who did it. The site names the person in a header; it only counts with the site's own secret.
  headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  if private.is_app_server()
    or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) ->> 'role' = 'service_role'
  then
    a_type := 'visitor';
    a_name := 'Website visitor';
    if headers ? 'x-actor' then
      actor := convert_from(decode(headers ->> 'x-actor', 'base64'), 'utf8')::jsonb;
      a_type := coalesce(actor ->> 't', a_type);
      a_id := actor ->> 'i';
      a_name := coalesce(left(actor ->> 'n', 120), a_name);
    end if;
  end if;

  if tg_table_name = 'admin_users' and tg_op = 'UPDATE'
    and (old_row -> 'last_login_at') is distinct from (new_row -> 'last_login_at')
  then
    act := 'signed_in';
    a_type := 'admin';
    a_id := new_row ->> 'id';
    a_name := new_row ->> 'name';
  elsif tg_op = 'UPDATE' and changes = '{}'::jsonb then
    return null;
  end if;

  select string_agg(private.log_clean(item -> c, true) #>> '{}', ' · ')
    into label
    from unnest(string_to_array(tg_argv[1], ',')) c
    where nullif(item ->> c, '') is not null;

  insert into public.activity_log
    (actor_type, actor_id, actor_name, action, item_type, item_id, item_label, job_id, pilot_id, changes)
  values (
    a_type, a_id, a_name, act, tg_table_name,
    case when tg_argv[0] <> '' then item ->> tg_argv[0] end,
    left(label, 200),
    case when tg_argv[2] <> '' then item ->> tg_argv[2] end,
    case when tg_argv[3] <> '' then item ->> tg_argv[3] end,
    changes
  );
  return null;
exception when others then
  raise warning 'activity log: % on % was not recorded: %', tg_op, tg_table_name, sqlerrm;
  return null;
end;
$$;

revoke all on function private.log_clean(jsonb, boolean) from public;
revoke all on function private.log_activity() from public;

do $$
declare
  r record;
begin
  for r in
    select * from (values
      -- table, id column, label columns, job column, pilot column
      ('admin_users', 'id', 'name', '', ''),
      ('agent_settings', 'agent', 'agent', '', ''),
      ('bids', 'id', 'source', 'brief_id', 'pilot_id'),
      ('client_accounts', 'id', '', '', ''),
      ('credit_ledger', 'id', 'reason', 'brief_id', 'pilot_id'),
      ('disputes', 'id', 'reference', 'brief_id', 'pilot_id'),
      ('handbook_entries', 'id', 'title', '', ''),
      ('job_briefs', 'id', 'custom_title,service_slug', 'id', ''),
      ('job_rescues', 'id', 'business_name', 'brief_id', 'claimed_pilot_id'),
      ('job_reviews', 'brief_id', '', 'brief_id', 'pilot_id'),
      ('outreach_suppressions', '', 'kind,reason', '', ''),
      ('pending_client_jobs', 'lead_id', 'lead_id,needed', 'lead_id', ''),
      ('pilot_access', 'pilot_id', '', '', 'pilot_id'),
      ('pilot_bid_rules', 'pilot_id', 'service_slug', '', 'pilot_id'),
      ('pilot_media', 'id', 'kind,caption', '', 'pilot_id'),
      ('pilots', 'id', 'business_name', '', 'id'),
      ('prospects', 'id', 'business_name', '', 'claimed_pilot_id'),
      ('radar_leads', 'id', 'title', 'id', ''),
      ('radar_muse_sent', 'lead_id', 'subject', 'lead_id', ''),
      ('sending_domains', 'id', 'domain', '', ''),
      ('strikes', 'id', 'reason', '', 'pilot_id'),
      ('worker_reports', 'id', 'report_date', '', '')
    ) as t (tbl, id_col, label_cols, job_col, pilot_col)
  loop
    continue when to_regclass('public.' || r.tbl) is null;
    execute format('drop trigger if exists log_activity on public.%I', r.tbl);
    execute format(
      'create trigger log_activity after insert or update or delete on public.%I
         for each row execute function private.log_activity(%L, %L, %L, %L)',
      r.tbl, r.id_col, r.label_cols, r.job_col, r.pilot_col
    );
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Check: the row below should say 'ok' in every column.
-- -----------------------------------------------------------------------------
select
  case when to_regclass('public.activity_log') is not null then 'ok' else 'missing' end as activity_log,
  case when (select count(*) from pg_trigger where tgname = 'log_activity') >= 22
    then 'ok' else (select count(*) from pg_trigger where tgname = 'log_activity') || ' of 22' end as recording,
  case when (select relrowsecurity from pg_class where oid = 'public.activity_log'::regclass)
    then 'ok' else 'OFF' end as security_rules,
  case when has_table_privilege('anon', 'public.activity_log', 'update')
      or has_table_privilege('anon', 'public.activity_log', 'delete')
      or has_table_privilege('service_role', 'public.activity_log', 'update')
      or has_table_privilege('service_role', 'public.activity_log', 'delete')
    then 'CAN BE CHANGED' else 'ok' end as cannot_be_changed,
  case when (select pg_get_constraintdef(oid) from pg_constraint where conname = 'admin_users_role_check') like '%ai_worker%'
    then 'ok' else 'missing' end as ai_worker_role;
