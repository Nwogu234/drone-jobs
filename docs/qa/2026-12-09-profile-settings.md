# Profile and settings pages: local end-to-end test, 9 December 2026

## Start here
- **Result:** 124 of 124 checks passed. Every account now has its own Profile page and Settings page: pilots, clients and admin team members.
- **To go live (owner):** merge the pull request, then run `supabase/account-settings-2026-12-09.sql` in the Supabase SQL editor (copy in project files `drone-jobs/sql/`). The last row should say `ok` five times. Until it is run, the new pages open but saving says "switches on shortly" and nothing changes.
- **Cost:** £0. No new services.

## What was built
- **Pilots** (tabs on the pilot desk: Pilot desk · Profile · Settings)
  - Profile: business and contact name, WhatsApp, website, new "About your business" text (up to 600 characters, shown on the public profile, no phone numbers, emails or links allowed), base city and postcode (re-located on the map when changed), travel distance, licence ID and level, insurance confirmation, services, drones. Owner gets an email when a pilot changes their business name, licence ID or certification, because pilots are listed without a manual check.
  - Settings: job alert emails, WhatsApp alerts, browser alerts; pause and restart listing (holiday or fully booked; credits stay); make a new private link (the old one stops working at once); download my data; close my account (asks why, warns about unused credits, suggests pausing instead; can be taken back).
- **Clients** (tabs on My quotes: My quotes · Profile · Settings)
  - Profile: name and phone, sign-in email shown, member since.
  - Settings: switch off quote emails and/or reminder emails (quotes still show on the dashboard), sign out on every device, download my data, close my account.
- **Admin team** ("My profile" and "Settings" in the admin menu for every role)
  - Profile: role, sign-in email, team since, last sign-in, change display name, list of what this role can and cannot do.
  - Settings: change own password (current password needed, 12+ characters, other devices signed out, this one stays in); sign out on every device. The owner sees step-by-step instructions to change ADMIN_PASSWORD in Vercel instead.
  - Account closure requests: Owner and Management see them with days left of the one-month legal deadline; only the owner can approve. Approving: pilot listing down, photos deleted, contact details removed, alerts off, desk link stops, any Pro subscription stopped in Stripe; client account deleted and their name, email, phone, site address and notes removed from their old requests. Payment records stay (6-year tax rule). The person gets a "your account is closed" email.
- **Privacy page:** "Your rights" now explains where to do it yourself.

## How it was tested
`next build` + `next start` on a private copy. Local Postgres 16 built from every file in `supabase/`, ending with the new SQL (run twice to prove it is safe to re-run). A stand-in for the Supabase API ran every query as the public role with the app secret, so the real security rules and column permissions applied. Fake email and fake Stripe servers recorded what was sent. Playwright drove Chromium on desktop and an iPhone 13 screen. Nothing touched the live site, database, email or Stripe.

| Area | Checks | Result |
|---|---|---|
| Pilot profile save; map point kept when the base did not move; owner email only for name/licence changes | 6 | Pass |
| Profile rules: contact details in the about text, too long, insurance, services, certification, name, website, phone, base not found | 12 | Pass |
| Profile security: made-up link, another pilot's link, cannot set own email/verified/Pro | 3 | Pass |
| Pause/restart listing, leaves public directory, team-hidden and suspended pilots cannot restart themselves | 6 | Pass |
| New private link: made, old stops, new works | 3 | Pass |
| Pilot data download (file, contents, no Stripe ids, refused without link) | 4 | Pass |
| Close request: saved once, owner emailed, can be taken back | 4 | Pass |
| Client: email choices, cross-site and signed-out refused, profile, download (own data only), sign out everywhere, close request | 10 | Pass |
| Reminder email not sent to a client who switched reminders off (daily job) | 1 | Pass |
| Admin: worker sign-in, profile, name, password rules, password change keeps this device and signs out others, old password stops, sign out everywhere | 10 | Pass |
| Admin closure list: worker cannot see, manager sees but cannot approve, owner approves | 5 | Pass |
| Approved pilot closure: listing, contact details, Stripe stop, photos, desk link, confirmation email, done once | 8 | Pass |
| Approved client closure: account gone, requests anonymised, others untouched, sign-in links removed | 5 | Pass |
| Database: public key cannot read or add closure requests; public directory shows the about text and no contact details | 3 | Pass |
| Pages on desktop and phone: tabs, forms filled in, save from page, pause/restart from page, close warning, public about text, client and admin pages, no sideways scroll, no script errors | 36 | Pass |
| Before the SQL is run: pages open, saving says "switches on shortly" and changes nothing, quote form unaffected | 8 | Pass |

Full output: project files `track-record/tests/2026-12-09-profile-settings/` (`results.txt`, `results-reminders.txt`, `results-before-sql.txt`, scripts). Screenshots: project files `drone-jobs/previews/profile-settings/`.

## Fixed during testing
- Before the SQL is run the database refuses profile edits; the page now says "Profile editing switches on shortly. Nothing was changed." instead of a vague error.

## Not covered / honest limits
- Moving a pilot's base to a new postcode uses the live map lookup, which the test machine cannot reach; only the "not found" path was tested. It is the same lookup the join form already uses live.
- Changing the sign-in email is not self-service yet: the pages tell people to email dispatch@hireadrone.co. Doing it safely needs a confirm-by-email step (and for clients, moving their old requests).
- Real Stripe cancellation was tested against a fake Stripe only.
