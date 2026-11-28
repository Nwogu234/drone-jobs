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
   words in the name (needs the free `COMPANIES_HOUSE_API_KEY`). Queued in `prospect_candidates`.
2. Enrich up to 30 candidates per run: try likely domains from the company name, accept a site
   only if it names the company (or its company number) and mentions drones, honour robots.txt,
   read the home and contact pages, pick a published role address (info@, hello@...) on the site's
   own domain, match services by keywords, use the meta description as the summary. Skips anyone
   whose site says no marketing email. Adds the result as a draft; the legal check still applies.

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
> Clemence, Drone Jobs
> [business postal address]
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
