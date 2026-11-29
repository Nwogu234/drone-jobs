-- =============================================================================
-- Hire a Drone: the Worker AI and Manager AI agents.
-- Run after admin-team-and-radar.sql (it uses private.is_app_server() and
-- admin_users). Safe to run more than once.
--
--   agent_settings    one row per agent: on or off, plus a little memory.
--   agent_actions     everything an agent did, so a person can check it.
--   agent_findings    problems the Manager AI found, for a person to resolve.
--   agent_briefings   the Manager AI's daily briefing for the owner.
--   worker_reports    human workers' daily reports, with the Manager AI's review.
--   assistant_messages questions human workers ask the Manager AI, and answers.
-- =============================================================================

create table if not exists public.agent_settings (
  agent       text primary key check (agent in ('worker', 'manager')),
  enabled     boolean not null default true,
  state       jsonb not null default '{}'::jsonb,
  last_run_at timestamptz,
  updated_at  timestamptz not null default now(),
  updated_by  text
);

insert into public.agent_settings (agent) values ('worker'), ('manager') on conflict (agent) do nothing;

create table if not exists public.agent_actions (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  agent       text not null check (agent in ('worker', 'manager')),
  run_id      uuid,
  kind        text not null,
  status      text not null check (status in ('done', 'skipped', 'failed')),
  summary     text not null,
  detail      jsonb
);
create index if not exists agent_actions_created_idx on public.agent_actions (created_at desc);
create index if not exists agent_actions_run_idx on public.agent_actions (run_id);

create table if not exists public.agent_findings (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  -- Same key = same problem: an open finding is not added twice.
  key          text not null,
  severity     text not null check (severity in ('info', 'warn', 'urgent')),
  about        text not null check (about in ('worker_ai', 'human', 'site', 'business')),
  title        text not null,
  body         text not null default '',
  assigned_to  uuid references public.admin_users (id) on delete set null,
  status       text not null default 'open' check (status in ('open', 'resolved')),
  resolved_by  text,
  resolved_at  timestamptz
);
create unique index if not exists agent_findings_open_key on public.agent_findings (key) where status = 'open';
create index if not exists agent_findings_status_idx on public.agent_findings (status, created_at desc);

create table if not exists public.agent_briefings (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  body        text not null,
  stats       jsonb
);
create index if not exists agent_briefings_created_idx on public.agent_briefings (created_at desc);

create table if not exists public.worker_reports (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  admin_user_id  uuid references public.admin_users (id) on delete cascade,
  author         text not null,
  report_date    date not null,
  answers        jsonb not null,
  counted        jsonb,
  review         text,
  verdict        text check (verdict in ('ok', 'check', 'problem')),
  constraint worker_reports_one_a_day unique (admin_user_id, report_date)
);
create index if not exists worker_reports_date_idx on public.worker_reports (report_date desc);

create table if not exists public.assistant_messages (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  admin_user_id  uuid references public.admin_users (id) on delete cascade,
  author         text not null,
  role           text not null check (role in ('user', 'assistant')),
  content        text not null
);
create index if not exists assistant_messages_user_idx on public.assistant_messages (author, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['agent_settings','agent_actions','agent_findings','agent_briefings','worker_reports','assistant_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Server manages %s" on public.%I', t, t);
    execute format('create policy "Server manages %s" on public.%I for all to anon, authenticated using (private.is_app_server()) with check (private.is_app_server())', t, t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
