# Hire a Drone

Multi-country commercial drone pilot marketplace and programmatic SEO directory.

> Get 3 Quotes from Licensed, Insured Local Drone Pilots in 30 Minutes

Built with Next.js 14 (App Router), TypeScript, Tailwind CSS, Supabase (Postgres) and Resend.

## What is in the box

| Route | What it does |
| --- | --- |
| `/` | Home page with country switcher, 4-step Client Quote Wizard, Founding Pilot banner and country directory |
| `/join` | 2-minute pilot onboarding. Licence, certification and insurance fields change per country |
| `/pilots` | Public pilot directory, filterable by country, service and Verified/Pro status |
| `/[country]` | 8 country landing pages |
| `/[country]/[city]` | 51 city landing pages |
| `/[country]/[city]/[service]` | 255 service x city landing pages |
| `/admin` | Password-protected dispatch dashboard with one-click WhatsApp brokering |
| `POST /api/briefs` | Geocodes the job, radius-matches pilots, saves the brief, emails pilots and the client |
| `POST /api/pilots` | Geocodes the pilot's base and saves the listing |
| `/sitemap.xml`, `/robots.txt` | Generated from the market and service config |

Every SEO page is statically generated and includes `generateMetadata` (title, description,
canonical), JSON-LD (`Service`, `FAQPage`, `BreadcrumbList`), a local-currency price guide, the
local regulator compliance checklist, nearby-city links and a pre-selected Quote Wizard.

## Project layout

```
supabase/schema.sql          Tables, indexes, RLS policies and column grants
src/config/markets.ts        8 markets: currency, regulator, insurance, cities
src/config/services.ts       5 services with localized rate multipliers
src/config/site.ts           Brand name, tagline, site URL
src/lib/geo.ts               Geocoding (postcodes.io + Nominatim), Haversine, matching
src/lib/email.ts             Resend email sending and templates
src/lib/seo.ts               Titles, descriptions, FAQs and JSON-LD for SEO pages
src/lib/admin-auth.ts        Admin cookie session
src/app/api/*                Route handlers
src/components/*             Quote wizard, join form, directory, SEO landing page
```

## 1. Local setup

Requires Node.js 18.17 or newer.

```bash
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev                  # http://localhost:3000
```

## 2. Supabase

1. Create a project at https://supabase.com/dashboard.
2. Open **SQL Editor**, paste the whole of `supabase/schema.sql` and run it. It is safe to re-run.
3. Open **Project Settings -> API** and copy:
   - Project URL -> `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` public key -> `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key -> `SUPABASE_SERVICE_ROLE_KEY` (server only, never expose it)

The server needs one of two ways to read private data:

- `SUPABASE_SERVICE_ROLE_KEY` (copy it from **Project Settings -> API**), or
- `SUPABASE_APP_SECRET`: any long random string. Store its hash in the database with the
  `insert into private.app_config ...` statement at the top of `supabase/schema.sql`, and set the
  same string as the environment variable. The live site uses this option.

Security model:

- `pilots`: anyone can insert (signup form). Full rows, including contact details, are readable
  only by the server.
- `pilot_directory`: a public view of verified pilots without `email`, `whatsapp_phone`,
  `contact_name`, `postal_code` or `regulator_license_id`. The `/pilots` page reads this.
- `job_briefs`: anyone can insert, only the server (admin dashboard, API routes) can read.
- New pilots are auto-verified (`is_verified` defaults to `true`) for the MVP launch. To review
  pilots by hand, change the default to `false` in the schema and in `src/app/api/pilots/route.ts`.
- To make a pilot Pro, set `is_pro = true` on their row in the Supabase Table Editor.

## 3. Resend

1. Create an API key at https://resend.com/api-keys -> `RESEND_API_KEY`.
2. Verify your sending domain at https://resend.com/domains, then set
   `RESEND_FROM_EMAIL`, for example `Hire a Drone <leads@yourdomain.com>`.

Until a domain is verified, Resend's default `onboarding@resend.dev` sender only delivers to your
own Resend account email, so pilots and clients will not receive emails. Verify the domain before
launch.

Emails sent:

- Pilot alert for each matched pilot (reply-to is the client, so a reply goes straight to them).
- Client confirmation.
- Pilot welcome on signup.
- Optional copy of every brief and signup to `ADMIN_NOTIFY_EMAIL`.

## 4. Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public key used by the `/pilots` directory |
| `SUPABASE_SERVICE_ROLE_KEY` | One of these two | Server key used by API routes and `/admin` |
| `SUPABASE_APP_SECRET` | One of these two | Server secret checked by the database, used instead of the service role key |
| `RESEND_API_KEY` | Yes | Sends pilot alerts and client confirmations |
| `ADMIN_PASSWORD` | Yes | Password for `/admin`. Use a long random string |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Canonical URLs, sitemap and email links, e.g. `https://www.yourdomain.com` |
| `RESEND_FROM_EMAIL` | Recommended | Verified sender, e.g. `Hire a Drone <leads@yourdomain.com>` |
| `ADMIN_NOTIFY_EMAIL` | Optional | Receives a copy of each new brief and pilot signup |
| `NEXT_PUBLIC_PRO_UPGRADE_URL` | Optional | Payment or booking link for Pro Verified / Priority Dispatch |

The site builds and renders without any of these. Forms return a clear "not switched on yet"
message until Supabase is configured.

## 5. Deploy to Vercel

1. Push this folder to a GitHub repository.
2. At https://vercel.com/new, import the repository. The Next.js preset needs no changes.
3. Add the environment variables from section 4 under **Settings -> Environment Variables**.
4. Deploy, then add your domain under **Settings -> Domains** and set `NEXT_PUBLIC_SITE_URL` to
   it. Redeploy so canonical URLs and the sitemap use the final domain.
5. Submit `https://www.yourdomain.com/sitemap.xml` in Google Search Console.

If `NEXT_PUBLIC_SITE_URL` is not set, the site falls back to the Vercel production domain.

## 6. Day-one dispatch workflow

1. Open `/admin` and sign in with `ADMIN_PASSWORD`.
2. Each brief lists its matched pilots with the distance to the job.
3. Tap **WhatsApp brief** to open `wa.me` with the job brief pre-filled for that pilot, or
   **Email** to open a pre-filled email.

## Admin team and roles

Run `supabase/admin-team-and-radar.sql` in the Supabase SQL editor once (after `schema.sql`).

- **Lord admin** (the owner): leave email empty and sign in with `ADMIN_PASSWORD`. Everything, including money, settings and the Team page.
- **Management admin**: own email and password. Briefs, pilots, credit refunds, Job Radar, assigning radar posts and checking workers.
- **Worker admin**: own email and password. Only the Job Radar queue.

Add people on `/admin/team`. Each person gets a password shown once, or chooses their own: "Email me a sign-in link" on `/admin` emails a one-hour, one-use link to the address on their account (`src/lib/admin-password-link.ts`, no database table needed). Pausing someone, changing their role or giving them a new password signs them out straight away. Permissions live in `src/lib/admin-auth.ts` (`can(session, "money")` etc.). Money pages should check `requireAdmin("money")` or `isLordAdmin()`.

## Job Radar

`/admin/radar` lists public posts where someone asks for drone work, each with a drafted reply and a quote link for their city and service. A person copies the reply, posts it from their own account and marks it done. Nothing is posted or messaged automatically.

- Sources: Reddit public search, Bluesky search, and any RSS feeds in `RADAR_FEED_URLS` (Google Alerts set to RSS). Search words are in `src/config/radar.ts`.
- Replies are written by Claude when `ANTHROPIC_API_KEY` is set, otherwise a keyword check and a template are used.
- It scans when someone opens the page (at most every 30 minutes), on "Look for new posts", and daily via Vercel Cron (`vercel.json`, needs `CRON_SECRET`).
- Posts found by hand (Facebook groups, Nextdoor, WhatsApp) can be pasted in to get a reply drafted.

## Worker handbook and follow-ups

Run `supabase/handbook-and-followups.sql` in the Supabase SQL editor (after `admin-team-and-radar.sql`).

- `/admin/handbook` is the workers' knowledge base: the jobs we pay for (only work a person can do), the rules, and step-by-step guides with screenshots. Every admin can read it; Lord and Management admins can edit entries, add new ones and upload screenshots. Starter entries live in `src/lib/handbook.ts` and are copied into the table the first time the page opens. Screenshots used by the starter guides are in `public/handbook/`.
- The Job Radar **Follow-ups** tab lists posted comments due a check for answers: a day after posting, then every two days, up to four checks or two weeks (`FOLLOWUP_*` in `src/config/radar.ts`). Workers see only their own.

## How matching works

1. The job location is geocoded. UK jobs try postcodes.io first, then OpenStreetMap Nominatim.
   All other countries use Nominatim, limited to that country. If both services fail, the
   coordinates of a configured city named in the query are used.
2. Verified pilots in the same country match when the Haversine distance to the job is within the
   pilot's `travel_radius_km`. Pro pilots and service specialists are ranked first.
3. If nobody covers the job, the nearest 5 pilots in the country are matched instead, so no lead
   dead-ends.

Nominatim's usage policy allows about 1 request per second. That is plenty for form submissions.
If volume grows, swap in a paid geocoder inside `src/lib/geo.ts`.

## Adding a city, market or service

- **City**: add a `city("Name", lat, lng)` line to the market in `src/config/markets.ts`. Its city
  page and 5 service pages are generated on the next build.
- **Market**: add an entry to `MARKETS`, a multiplier to `BASE_RATE_MULTIPLIERS` in
  `src/config/services.ts`, and the code to the two `country_code` check constraints in
  `supabase/schema.sql`.
- **Service**: add an entry to `SERVICES` in `src/config/services.ts`.

## Scripts

```bash
npm run dev        # local development
npm run build      # production build, statically generates all SEO routes
npm run start      # serve the production build
npm run lint       # ESLint
npm run typecheck  # TypeScript
```
