# Pilot recruitment: finder fixes and worldwide registration (4 Dec 2026)

## Why
Goal from CLEMENCE: at least 100 registered pilots in every country. Live state on 4 Dec:
1 real pilot (UK), 42 drafts (UK 15, IE 5, AU 12, CA 10), 375 UK companies waiting.

Problems found in the finder:
- 120 of 181 checked register companies (UK 85, IE 35) were marked "no website" because the
  finder only guessed domains from the company name.
- Australia: the CASA ReOC list now loads its entries with JavaScript, so a plain fetch gets an
  empty list. 12 pages were read, 0 businesses found.
- Canada, South Africa, Nigeria, UAE and Germany had no automatic source at all.
- The finder ran once a day, 30 websites per run.
- Pilots outside the 8 launch countries could not sign up at all.

## What changed
- Web lookup (Brave, key already in Vercel) when the domain guess fails, plus one retry for old
  "no website" rows (attempts = 1).
- Daily web sweep of drone businesses in CA, AU, ZA, NG, AE, DE (108 city/query steps, interleaved).
- Search budget 7 per run (about 850 a month with 4 runs a day), inside Brave's ~US$5 monthly credit.
- Finder runs 4 times a day (03:00, 11:00, 15:00, 19:00 UTC). Hobby plan allows one run per cron
  entry per day, so passes 2 to 4 are extra entries with ?pass=N.
- /join/worldwide: pilots in any other country register free (not public, no jobs). Launch-news box
  is unticked by default (consent must be opt-in). Admin outreach page shows pilots per launch
  country against the 100 goal and registrations per other country.
- New table: supabase/pilot-registrations-2026-12-04.sql (must be run in Supabase).

Email rules are unchanged: drafts in DE, ZA, NG, AE are created but held from email.

## Checks run
- tsc, next lint, next build: pass.
- Unit check: sweep plan 108 steps (CA 24, AU 21, DE 21, ZA 15, NG 15, AE 12); search parsing skips
  social/directories/marketplaces and dedupes www and bare domains.
- API: GB / UK code refused with "use the main sign-up form"; bad email, no services, unknown
  country refused with the right message; without a database it fails safely (503).
- Screenshots: project files drone-jobs/previews/worldwide-pilots/.
- Not tested: live Brave calls (the cloud sandbox cannot reach Brave) and a real insert (table not
  created yet). Check the first cron runs after merge.
