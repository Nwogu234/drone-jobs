-- =============================================================================
-- 02 Set the app secret. Run AFTER 01-foundation.sql, once per project.
--
-- 1. Make a long random secret. Easiest: open https://www.random.org/strings/
--    (or ask Claude for one) and use 48 letters and numbers.
-- 2. Put the SAME secret in Vercel as the environment variable SUPABASE_APP_SECRET.
-- 3. Replace PASTE-YOUR-SECRET-HERE below with it, then press Run.
--
-- Only a fingerprint (hash) of the secret is saved, never the secret itself.
-- Do NOT save this file with the real secret in it anywhere afterwards.
-- To change the secret later: run this again with the new one, then update Vercel.
-- =============================================================================

insert into private.app_config (key, value)
values ('server_secret_sha256', encode(sha256(convert_to('PASTE-YOUR-SECRET-HERE', 'utf8')), 'hex'))
on conflict (key) do update set value = excluded.value;

-- Should say: secret_saved = true
select exists (select 1 from private.app_config where key = 'server_secret_sha256'
  and value <> encode(sha256(convert_to('PASTE-YOUR-' || 'SECRET-HERE', 'utf8')), 'hex')) as secret_saved;
