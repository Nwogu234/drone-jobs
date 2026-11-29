-- =============================================================================
-- Security fixes, 29 November 2026 (outside security review: F01, F19 and Gemini #5)
-- Paste this whole file into Supabase -> SQL Editor -> New query, and press Run.
-- Safe to run more than once.
-- =============================================================================

begin;

-- F01. Only our own server may add pilots and job briefs. Before this, anyone
-- holding the public key (it is in every page) could insert a pilot with the
-- Founders' deal dates filled in, and the daily job would then give it credits.
alter policy "Public can register as a pilot" on public.pilots
  with check ((select private.is_app_server()));

alter policy "Public can submit a job brief" on public.job_briefs
  with check ((select private.is_app_server()));

-- F19. Outside testers' pilots (names starting "TEST MANUS") never appear in
-- the public directory, even to someone reading the database view directly.
create or replace view public.pilot_directory as
  select
    id, created_at, country_code, business_name, city, travel_radius_km,
    certification_level, has_commercial_insurance, specialties, drone_models,
    portfolio_url, is_verified, is_pro
  from public.pilots
  where is_verified = true
    and upper(btrim(business_name)) not like 'TEST MANUS%';

-- Gemini #5. Client strikes are now matched by one form of the address, so
-- "name+x@" or extra Gmail dots cannot dodge a suspension. Bring any existing
-- client strikes into that form (the site does the same for new ones).
do $$
begin
  if to_regclass('public.strikes') is not null then
    update public.strikes
    set client_email = case
      when split_part(client_email, '@', 2) in ('gmail.com', 'googlemail.com')
        then replace(split_part(split_part(client_email, '@', 1), '+', 1), '.', '') || '@gmail.com'
      else split_part(split_part(client_email, '@', 1), '+', 1) || '@' || split_part(client_email, '@', 2)
    end
    where client_email is not null and client_email like '%@%';
  end if;
end $$;

commit;

-- -----------------------------------------------------------------------------
-- Check for misuse (read only). Card payments are not live yet, so nobody
-- should have the Founders' deal or Pro dates. If this returns any rows, tell
-- Claude in the project and do not delete anything yourself.
-- -----------------------------------------------------------------------------
select id, created_at, business_name, email, launch_offer_used_at, pro_until, is_pro
from public.pilots
where launch_offer_used_at is not null or pro_until is not null or is_pro = true
order by created_at desc;
