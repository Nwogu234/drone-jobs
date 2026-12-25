# Pre-built pilot profiles and claim emails

We build a private draft profile for each drone business from public business information, then
email the business once (plus up to two short follow-ups) inviting it to claim the draft.

## How it works

1. **Collect** public business facts into the CSV template (`/api/admin/outreach/template`).
   One row per business: name, legal form, company number, public licence reference, city,
   website, the business email *and the page where the business published it*, services, a
   one-line summary, and the source URLs.
2. **Import** the CSV at `/admin/outreach`. Duplicates, existing pilots and anyone on the
   do-not-contact list are skipped.
3. **Legal check.** Every draft shows whether it may be emailed (`emailEligibility()` in
   `src/lib/outreach.ts`). Only drafts that pass go out.
4. **Send** the next batch: "Add to Instantly campaign" (with `INSTANTLY_API_KEY` and
   `INSTANTLY_CAMPAIGN_ID` set) or "Download CSV for Instantly". Instantly sends from the separate
   outreach domain, runs the follow-ups and stops when someone replies.
5. **Claim.** The private link `/claim/<id>.<signature>` shows the draft (never public, `noindex`).
   "Claim" opens `/join` pre-filled; on sign-up the draft is marked claimed and the founder offer
   applies. "Delete" removes the draft and adds the email and website domain to the
   do-not-contact list.
6. **Opt-out.** `/api/unsubscribe?t=…` unsubscribes in one click (GET) and supports RFC 8058
   one-click POST. Opt-outs, deletions and claims are also pushed to Instantly's block list.
7. **Retention.** Unclaimed drafts are deleted 30 days after the first email, and never-emailed
   drafts after 90 days (`purgeStaleProspects()`), keeping only a do-not-contact entry.

Tables: `supabase/outreach.sql` (run after `schema.sql`). Links are signed with
`OUTREACH_LINK_SECRET` (falls back to `SUPABASE_APP_SECRET`). Changing it breaks links already sent.

## Automatic finder

`src/lib/prospect-finder.ts`, run nightly by the Vercel cron in `vercel.json`
(`/api/cron/prospects`, needs `CRON_SECRET`) and by "Run finder now" in `/admin/outreach`.

1. Discover: 2 pages of the CASA ReOC holders list per run (companies only, individuals skipped)
   and one page of Companies House advanced search for active Ltd/LLP/PLC companies with drone
   words in the name (needs the free `COMPANIES_HOUSE_API_KEY`). Also, Australia's ABN Lookup
   (one drone word per run, needs the free `ABN_LOOKUP_GUID` from
   https://abr.business.gov.au/Tools/WebServices) and, once a week, every active Irish Ltd/DAC/PLC
   with a drone word in its name from the CRO open data register (free, no key). Canada has no
   register API that searches by name, so Canada and the other markets rely on web search.
   Queued in `prospect_candidates`.
2. Enrich up to 30 candidates per run: try likely domains from the company name, accept a site
   only if it names the company (or its company number) and mentions drones, honour robots.txt,
   read the home and contact pages, pick a published role address (info@, hello@...) on the site's
   own domain, match services by keywords, use the meta description as the summary. Skips anyone
   whose site says no marketing email. Adds the result as a draft; the legal check still applies.

## Drafts from the Job Radar

Pilots who advertise in public posts can get a private draft too (SQL:
`supabase/radar-leads-2026-12-22.sql`). These rows carry `lead_ids`, a random `link_key` (their link is
`/claim/<link_key>`, made in the database instead of signed) and `outreach_hold = true`, so the
autopilot, exports and job rescue never email them. `country_code` is empty when the post did not say.
Client jobs found the same way wait in `pending_client_jobs`: not in `job_briefs`, never shown and never
sent to pilots, until the person who posted agrees.

## Why drafts stay private until claimed

Publishing listings for businesses that never signed up would show clients pilots who cannot
reply, could mislead clients into thinking those businesses work with us (consumer protection
law), and makes the business's data public without a choice. A private draft still gives the
"we already built it for you" hook, with none of that risk.

## Legal rules by market (built into the eligibility check)

| Market | Rule | What we do |
| --- | --- | --- |
| UK | PECR: unsolicited email is allowed to companies (Ltd, LLP, PLC), not to sole traders or partnerships | Companies only |
| Ireland | ePrivacy Regulations 2011: same split | Companies only |
| Canada | CASL implied consent: address conspicuously published by the business, no "no marketing" note, message relevant to their role. Sender name, postal address, unsubscribe honoured within 10 business days | Needs `email_source_url` |
| Australia | Spam Act inferred consent: same conspicuous publication test. Unsubscribe within 5 business days | Needs `email_source_url` |
| Germany | UWG section 7: cold email to businesses needs prior consent | Not emailed |
| South Africa | POPIA section 69: electronic direct marketing needs consent | Held |
| UAE, Nigeria | Held until the first wave has results | Held |
| United States | CAN-SPAM (15 U.S.C. 7701-7713): business email allowed without prior consent if headers and subject are honest, the email says it is an advertisement, gives a valid postal address and a working opt-out honoured within 10 business days. No address harvested from a site that says it does not give addresses out. State laws (e.g. California B&P 17529.5, Washington CEMA) add damages for false or misleading headers and subject lines | Needs `email_source_url` on the business's own site; sites with a "we do not share email addresses" or "no marketing" note are skipped; separate US campaign with the advertisement line |

Every email: real sender name, business postal address, honest subject line, why we are
writing (we found their business on their own website / public register), one-click unsubscribe,
and a link to delete the draft. GDPR basis for UK/IE: legitimate interests (business contact
data, B2B, clear opt-out, short retention).

## Sources

Use: regulator public registers (CASA ReOC holders list in Australia), company registers
(Companies House, CRO Ireland, Corporations Canada), and each business's own website for its
services and published contact address.

Do not use: Google Places / Maps results as stored data (Google's terms forbid storing it),
LinkedIn, Facebook, association member directories, or bought lists. Never guess email addresses
(firstname@company) and never store personal mobile numbers.

## Sending infrastructure

Resend is **not** used for these emails: its acceptable use policy bans cold outreach, and a
ban would also stop the site's own emails. Cold email goes through Instantly, from 2 Google
Workspace mailboxes on a separate look-alike domain (not hireadrone.co), warmed up for 3 weeks
first. Start at 20 emails per mailbox per day, build to 30.

## Email copy

Variables come from the export: `{{company_name}}`, `{{city}}`, `{{country}}`, `{{services}}`,
`{{claim_url}}`, `{{unsubscribe_url}}`, `{{founder_credits}}`, `{{commission_free_until}}`.
Send as plain text.

**Email 1 (day 0).** Subject: `{{company_name}}: your drone pilot profile (draft, not public)`

> Hi,
>
> I run Drone Jobs, where businesses in {{country}} post drone work (roof inspections, surveys,
> mapping, aerial media) and local licensed pilots quote on it.
>
> I've drafted a profile for {{company_name}} from your website: {{services}} around {{city}}.
> It's private. Nobody can see it until you claim it.
>
> Claim it in 2 minutes and you get our founder offer:
> - No commission on any job until {{commission_free_until}} (5 years)
> - {{founder_credits}} free founder credits to quote on your first jobs
>
> See your draft: {{claim_url}}
>
> Not for you? The same page has a delete button and we remove everything.
>
> Clemence, Hire a Drone
> Clemence Nwogu, 43 Aylands Road, Enfield, EN3 6PW, United Kingdom
> Unsubscribe in one click: {{unsubscribe_url}}

**Email 2 (day 4).** Subject: `Re: {{company_name}}: your drone pilot profile (draft, not public)`

> Hi, a quick follow-up. Job briefs in {{country}} go to claimed profiles first, and founder
> spots are limited to 25 per country. Your draft is still here: {{claim_url}}
>
> Clemence
> Unsubscribe: {{unsubscribe_url}}

**Email 3 (day 11).** Subject: `Deleting your draft profile`

> Hi, last note from me. If {{company_name}} doesn't claim its draft, we delete it in a couple
> of weeks and won't email again. Claim it here if you'd like the 5 years without commission
> and {{founder_credits}} free credits: {{claim_url}}
>
> Clemence
> Unsubscribe: {{unsubscribe_url}}

## Job rescue: a real job with no pilot

When a client's job matches no pilot, the dispatch dashboard shows **Find pilots for this
job** on that brief. A team member presses it after checking the job is real (that check is
the verification). Code: `src/lib/job-rescue.ts`, table `supabase/job-rescue.sql`, results
page `/admin/rescue/<brief id>`.

1. **Search near the job**, in this order: our own drafts in that city or region; public
   registers (Companies House by location in the UK, CRO open data by address in Ireland, the CASA and ABN lists in Australia); then a web
   search in any country (needs `BRAVE_SEARCH_API_KEY`). Directories, social sites and
   marketplaces are skipped. Each business's own website is read for a published business
   email, exactly like the finder.
2. **Build the draft** (or reuse the existing one), then apply the same legal check as the
   profile emails (UK/IE companies only, CA/AU need the page the email was published on,
   DE/ZA/AE/NG not emailed, the do-not-contact list).
3. **Limits:** at most 10 businesses emailed per job, at most one job email per business per
   week, and job emails count toward the 3-email limit per business. Countries outside our
   email markets are listed as "Contact by hand" with website and phone.
4. **Send** through a second Instantly campaign (`INSTANTLY_RESCUE_CAMPAIGN_ID`). Until it is
   set, businesses are saved as "Ready to email" and sent on the next search.
5. **Claim:** the link opens their private draft with the job (service, area, timing; never
   the client's details). When they claim, the full brief with the client's contact is
   emailed to them at once, and the row on the results page turns "Claimed".

Rescue campaign variables: `{{company_name}}`, `{{job_service}}`, `{{job_area}}`,
`{{job_country}}`, `{{job_timing}}`, `{{claim_url}}`, `{{unsubscribe_url}}`,
`{{founder_credits}}`, `{{commission_free_until}}`. One email only, no follow-ups. Plain text.

**Rescue email.** Subject: `Drone job in {{job_area}}: {{job_service}}`

> Hi,
>
> A client in {{job_area}} has asked for quotes for {{job_service}} ({{job_timing}}), and none
> of the pilots on Hire a Drone cover that area yet. {{company_name}} looks like a good fit.
>
> I've drafted a private profile for you from your website. Claim it (free, 2 minutes) and the
> full brief with the client's contact details comes straight to your inbox. You quote and
> invoice them directly.
>
> Founder offer when you claim: no commission on any job until {{commission_free_until}}, plus
> {{founder_credits}} free credits.
>
> See the job and your draft: {{claim_url}}
>
> Not for you? The same page deletes the draft and we won't email again.
>
> Clemence, Hire a Drone
> Clemence Nwogu, 43 Aylands Road, Enfield, EN3 6PW, United Kingdom
> Unsubscribe in one click: {{unsubscribe_url}}


## Outreach autopilot (Worker AI)

Owner switches it on in Admin > Outreach ("Switch autopilot on", with a first sending day). From then the
Worker AI's daily run (06:00 UTC, `src/lib/outreach-autopilot.ts`) does, in order:

1. Safety: reads each campaign's sent / bounced / unsubscribed counts from Instantly. After 40 sent, a bounce
   rate over 4% or unsubscribe rate over 3% pauses both campaigns, sets the autopilot to "paused for safety",
   opens an urgent finding and emails the admin. Only the owner can switch it back on.
2. Poor matches (`poorMatchReason` in `src/lib/outreach.ts`: wrong names taken from page titles, shops,
   marketplaces, no drone services) are never emailed, and any already in Instantly are removed.
3. Footer postal address (from `src/config/legal.ts`) replaces the placeholder; daily caps follow the
   warm-up ramp in `src/config/agents.ts` (10 a day per mailbox, 15 from day 21, up to 30 from day 42);
   job rescue gets 6 a day of that.
4. Adds the day's new drafts that pass `emailEligibility` (PECR / CASL / Spam Act rules) to the claim campaign.
5. Switches both campaigns on.

Every step is in the Worker AI's track record (Admin > AI agents). "Pause all cold email" is the kill-switch.

## Recruiting where jobs appear (demand map)

Code: `src/lib/demand.ts`, `src/lib/demand-recruit.ts`, settings in `src/config/demand.ts`.

Every Worker AI run, before the outreach autopilot:

1. **Demand map.** Real job briefs (last 45 days; extra weight when no pilot was in range; owner's and TEST MANUS jobs left out) and Job Radar finds (last 30 days, confidence 50+, town read from the post) are grouped into hotspots within 40 km. Each hotspot's *need* is its demand divided by 1 + the pilots whose travel radius covers it. Radar towns and draft towns are looked up on OpenStreetMap at most 15 a run (1 a second) and cached in `outreach_state` key `demand_geocache`. The map is saved in key `demand_map` and shown on Admin > Outreach.
2. **Search near uncovered hotspots.** For at most 2 hotspots a run, in countries we may email (`OUTREACH_RULES[...].open`), with no pilot in range and fewer than 8 drafts nearby, not searched in the last 14 days (key `demand_sweeps`): Companies House (UK) / CRO (IE) / CASA list (AU) near the town, plus one Brave web search. Businesses with a published email become private drafts. Nothing is sent here.
3. **Order of the day's emails.** The autopilot sorts the drafts that pass the legal check by how close they are to a hotspot with need (within 60 km), then oldest first. The daily cap and the legal check are unchanged.

Hotspots in countries we do not email (for example the US or India) are only reported in the Worker AI log and on the admin page.

## Job Radar sources (December 2026)

- **Reddit** closed public search to readers without an approved API key on 30 May 2026, and commercial use needs a deal with Reddit. Without `REDDIT_CLIENT_ID`/`REDDIT_CLIENT_SECRET` the radar now skips Reddit with one note.
- **Bluesky** public search answers 403 to readers who are not signed in. Set `BLUESKY_HANDLE` and `BLUESKY_APP_PASSWORD` (a free app password from a read-only account) and the radar searches it. Until then the Manager AI shows an info finding.
- **Google Alerts feeds** (`RADAR_FEED_URLS`) are the only source working without keys.
- **Web search** (`src/config/radar-web.ts`, Brave) runs up to 8 searches a scan and 24 a day.
- **Searches around our pilots come first** (`src/lib/radar/pilot-areas.ts`): each signed-up pilot's town, nearby larger towns and country are searched from the next scan after they join, up to 5 of the 8 searches, each at most once a day. South African pilots get the whole country, plus South African tender sites. Each service a pilot lists is searched too, in public Facebook groups (`RADAR_SERVICE_WORDS`); with many searches they take turns, the longest-waiting first. Their finds are read before the others. The searches used are listed in the last scan's note on Admin > Job Radar.
- Search words (`src/config/radar.ts`) now include 7 languages; each scan runs 12 of them in turn.

## United States (added 9 Dec 2026)

- `us` is a full market (FAA Part 107, USD prices, ZIP codes, towns, business guide). SQL:
  `supabase/us-market-2026-12-09.sql` widens the country checks on `pilots` and `prospects`.
- The outreach autopilot creates a separate Instantly campaign, "Claim your profile (US)", the
  first time a US draft passes the legal check: same emails and mailboxes as the claim campaign,
  sent 08:00-17:00 US Central (America/Chicago, one of Instantly's allowed zones), with the line
  `AD_DISCLOSURE` added to every email. Its id is saved in `outreach_state` key
  `instantly_us_campaign_id` (or set `INSTANTLY_US_CAMPAIGN_ID`).
- Each day the mailboxes' claim emails are split between the US campaign and the other one by
  uncovered demand (`usShare()`), between `US_SHARE_MIN` and `US_SHARE_MAX` (25-75%).
- Job rescue emails can reach US businesses, so the rescue campaign also gets the advertisement
  line before any US lead is added. The admin "Add to Instantly" button sends US drafts only to
  the US campaign.
- Demand recruiting (`src/lib/demand-recruit.ts`) now searches US hotspots too (web search only:
  the US has no national register of drone businesses to search by name).

## Emails about found jobs, and reply alerts (24 Dec 2026)

**Job emails** (`src/lib/job-calls.ts`, 07:20, 13:20 and 19:20 UTC). Off until the owner switches them on at
`/admin/found-jobs`, where the page lists exactly who would get one and the words.

- Source: open one-off jobs on the Found jobs page with a map position, posted in the last 14 days (30 once the poster
  said yes). Never vacancies, and never a radar lead nobody has checked.
- Signed-up pilots: from dispatch@, within their travel distance. In South Africa, anywhere in the country
  (`JOB_CALL_WHOLE_COUNTRY`). One-click stop link.
- Pilots with only a private draft: one job email in total, through a separate Instantly campaign the site creates, at
  most 6 a day, within 80 km, and only if `emailEligibility()` allows it. Only 3 to 9 days after their first claim
  email, because the third claim email (day 11) promises not to write again. Nobody who replied or opted out.
- Signed-up pilots hear what is needed, when and the pay, never who posted it (owner, 25 Dec 2026). Before the poster
  says yes, pilots with only a draft hear only that work exists in the area, or the same as signed-up pilots. The owner
  chooses.
- The safety pause and the owner's Pause button cover this campaign too.

**Reply alerts** (`src/lib/replies.ts`). Every real reply is emailed to `ADMIN_NOTIFY_EMAIL` once.

- Instantly: checked every 10 minutes, because its webhooks need a dearer plan. If the check fails for an hour, the
  owner is told. The Instantly key needs the `emails:read` scope.
- dispatch@: Resend calls `/api/webhooks/inbox` (event `inbox.email.received`, secret `RESEND_INBOX_WEBHOOK_SECRET`).
- Not covered: Muse's own mailbox, social@hireadroneuk.co.uk.

## A/B test of the first email (25 Dec 2026)

`src/lib/email-test.ts`, run by the outreach autopilot each morning. Table: `supabase/email-test-2026-12-25.sql`.
Results: `/admin/outreach`.

- **A** is the claim email as it is. **B** opens with a found job near the pilot; they claim to see it. The words are
  `JOB_FIRST_EMAILS` in `src/lib/instantly.ts`.
- In it: pilots never emailed before (new drafts, or still waiting in Instantly), who pass the legal check and have an
  open found job within 80 km, posted at most 12 days ago. Given A or B at random, in pairs.
- Each version has its own Instantly campaign, copied from the claim campaign, with the same mailboxes, hours, days and
  daily amount. Together they use at most two thirds of a region's daily emails.
- If the job closes before a first email goes, that pilot leaves the test.
- After claiming, a pilot who got B is emailed the job and sees it on the claim page, without the poster's name.
- Clear answer: 6 claims against none. Otherwise 280 pilots per version (1% against 5%). The owner is emailed.

**Queue.** The site marks a draft "emailed" when it hands it to Instantly. Drafts still waiting there keep today's date
until the email really goes, come before follow-ups, and no more are added behind a full queue.
