-- =============================================================================
-- 03 Admin team logins. Run after 01. Safe to run more than once.
--
-- The owner is NOT stored here: the owner signs in at /admin with
-- ADMIN_PASSWORD and no email, so nobody in this table can ever change or
-- remove the owner. Managers and workers each get their own email + password,
-- stored as scrypt hashes, never as plain text.
-- =============================================================================

create table if not exists public.admin_users (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  email            text not null,
  name             text not null,
  role             text not null check (role in ('manager', 'worker')),
  password_hash    text not null,
  -- Bumped on password reset, role change or removal: signs the person out everywhere.
  session_version  integer not null default 1,
  is_active        boolean not null default true,
  last_login_at    timestamptz
);
create unique index if not exists admin_users_email_key on public.admin_users (lower(email));
