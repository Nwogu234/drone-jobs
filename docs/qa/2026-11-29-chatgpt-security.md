# Security code review (ChatGPT), 29 November 2026

- **Tool:** ChatGPT, reading the five-part code export (94 files, about 11,500 lines). No live testing.
- **What:** backend security review: database rules, money and credits, Dispute Lab, outreach, webhooks, cron jobs.
- **Commit reviewed:** the code export of `main` at `ad79722` (PR #14), before PR #17.
- **Also covered:** the review re-checked Gemini's eight earlier findings and confirmed all eight. They are listed at the end with their status.
- **Not covered:** the live site, Stripe in practice (card payments are off), load testing.
- **Fixes:** pull request "Fix issues from the Manus QA run and the security review (29 Nov)" on branch `claude/project-thread-4mx9zz` (PR #17).
- **Database change:** `supabase/security-fixes-2026-11-29.sql`, pasted by the owner into the Supabase SQL editor. Until it is run, F01 stays open on the live site.

## Findings

Severity is the reviewer's: Critical, High, Medium, Low.

| ID | Sev. | Finding | Status |
|---|---|---|---|
| F01 | Critical | Anyone with the public key could insert a pilot with Founders' or Pro dates filled in, and the daily job would pay it credits. | **Fixed** (needs the SQL file run). Only the site's own server can add pilots and job briefs. The SQL file also lists any pilot with those dates set, as a misuse check. |
| F02 | Critical | A claim link could be used again and again to get the Founders' bonus. | **Fixed.** A claim link only works while the profile is unclaimed, the claim can only happen once, and the welcome bonus is keyed to the profile, so it is paid once. |
| F03 | High | Signup gave control of a listing before the email address was proven. | **Partly fixed.** The private desk link is now only sent by email, never shown on the signup screen, so only the mailbox owner can manage the listing. Holding a listing back until the email is confirmed is still open (owner decision). |
| F04 | High | A removed Management login kept access to private pages and refunds until its cookie expired. | **Fixed.** Every admin page and action rechecks the login against the database. |
| F05 | High | A storage error while checking files could delete evidence a party had attached. | **Fixed.** Any storage error stops the submission with a "try again" message and nothing is deleted. Only files the party left out are removed. |
| F06 | High | A pilot could open a dispute on a job they had no part in. | **Fixed.** Both sides must be linked to the job: matched, quoted, assigned, or invited through job rescue. |
| F07 | High | A made-up or repeated job request can spend real pilots' credits through automatic quotes. | **Partly fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). A double-clicked request is saved once, the same client asking for the same job within 7 days, or sending 3+ jobs in 24 hours, gets no automatic quotes, and map points outside the country are ignored. Confirming the client's email first is still an owner decision. |
| F08 | High | Job payment checkout trusts the current assignment and amount. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Stripe must report the exact agreed amount, the same pilot and credits, or nothing is paid. |
| F09 | High | Payment completion could be marked done while the credits were not added. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Credits are added first, then the job is marked paid, both only once. |
| F10 | High | One pilot could buy the one-time Founders' deal more than once. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). A second Founders' payment is refunded automatically and gives nothing. |
| F11 | High | Late or unrelated Stripe events could give the wrong benefits. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Only the pilot's current Pro subscription counts; old or unrelated events are ignored; test and live events are kept apart. |
| F12 | High | If expiring old credits failed, the quote went ahead anyway and could leave a negative balance. | **Fixed.** A quote now stops if expiry fails. Each automatic quote is tried on its own, so one failure does not stop the job being sent. |
| F13 | High | A quote or job is saved and charged even if every email about it fails. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Failed emails wait in a queue and a daily job retries them (up to 8 times). |
| F14 | High | A permanent job link also allows billing and future alerts. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). A job link cannot open billing, and stops working for payments and alerts after 30 days. |
| F15 | High | Two admins approving at once could add two strikes or overwrite an appeal result. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Database rule: one strike per side per case. |
| F16 | High | The 7-day reply deadline depends on a sweep the reviewer thought was not scheduled. | **Fixed.** The sweep is scheduled daily (the reviewer missed `vercel.json`), it now runs in batches until all overdue cases are done, and a reply sent after the deadline is refused at the time it is sent. |
| F17 | High | The admin's private appeal note was loaded into the public gallery data. | **Fixed.** The gallery only gets "upheld" or "changed". |
| F18 | High | Job rescue could show a business a precise address before it claimed. | **Fixed.** Rescue emails and claim pages only ever name the town; if the town cannot be told from the address, rescue does not run. |
| F19 | High | Test data was only kept apart in the main matcher. | **Fixed.** The public pilot directory view (needs the SQL file) and job rescue now also skip test data, so a test job never contacts a real business. |
| F20 | High | An unsubscribe can be confirmed while the cold-email tool keeps sending. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). A refused block is retried once, then queued and retried daily. |
| F21 | High | Long lists are cut at 1,000 rows, so opt-outs and credit balances could be wrong. | **Fixed.** The do-not-contact list, the import duplicate check and all credit balance and expiry reads now read every page. |
| F22 | High | Evidence files are trusted to be what the uploader says they are. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). The real stored size is used and the file's first bytes must match its type before the AI reads it. |
| F23 | Medium | Job rescue treats a found business as invited. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Only businesses actually emailed count as invited; an invitation can be used once. |
| F24 | Medium | Job rescue limits can drift between runs. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Caps count sent and claimed invitations, and the 7-day gap uses the time the email went out. |
| F25 | Medium | Job rescue can recreate a removed or opted-out business. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Opted-out businesses and domains are skipped before anything is created; blocked rows keep no contact details. |
| F26 | Medium | A source link alone passes the Canada and Australia outreach check. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). The email must be on the business's own website domain. |
| F27 | Medium | Suspension was checked differently in different places. | **Fixed** for quoting: a suspended or unverified pilot can no longer quote or take a free job from an old link. |
| F28 | Medium | New case links leave older ones working. | **Not a bug** for now. Each email has its own private link to the same case on purpose; the Manus run logged the same thing (finding 40). |
| F29 | Medium | Outgoing requests accept addresses beyond the intended providers. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Website checks refuse private addresses and follow at most 4 redirects; push only goes to known browser push services. |
| F30 | Medium | Re-running the database setup file could fail on valid data. | **Fixed.** The setup file's checks now use the final lists of values. |
| F31 | Medium | Job coordinates can disagree with the country; custom jobs reach few pilots. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Map points outside the country are ignored; custom jobs say "up to" the number of pilots. |
| F32 | Medium | The Founders' deal clock can start on a failed alert. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). The Founders' clock only starts once an email was actually delivered. |
| F33 | Medium | Cron retries repeat reminders; month-end dates drift. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Each reminder is sent once; month-end dates stay on the last day of the month. |
| F34 | Medium | Job payments change agreed prices with minor units. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Prices keep their pence (149.99 stays 149.99). |
| F35 | Medium | Retired domains and other workers' records could be changed through other buttons. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Radar records change only if nobody else changed them first. |
| F36 | Medium | Per-server limits do not cap shared costs. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Admin sign-in and the AI brief helper share one limit across all servers. |
| F37 | Medium | Next.js 14 is an older release line. | **Open.** Next.js upgrade is its own piece of work; no known exploit affects this site today. |
| F38 | Medium | A WhatsApp STOP could be lost or applied to one profile only. | **Fixed.** STOP and START apply to every profile with that number, and a failed write makes WhatsApp retry. |
| F39 | Medium | An owner's credit adjustment could run twice on retry. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). Each gift has a one-time id, so pressing Add twice adds once. |
| F40 | Low | Asking for a new desk link stops the old one before the new one arrives. | **Fixed** in the launch-fixes PR (1 Dec, branch `claude/project-thread-11zrw2`). The old desk link keeps working until the new one is opened. |

## Gemini's earlier findings (re-checked by this review)

| # | Finding | Status |
|---|---|---|
| G1 | A client could open a dispute against a pilot not on their job. | **Fixed** (with F06). |
| G2 | The WhatsApp webhook accepted unsigned requests when its secret was missing. | **Fixed.** It refuses all requests until the secret is set. |
| G3 | Workers could clear a sending domain. | **Fixed** (with F35). |
| G4 | A suspended pilot could still quote from an old job link. | **Fixed** (with F27). |
| G5 | Email aliases (name+x@, Gmail dots) could dodge a client suspension. | **Fixed.** Strikes are stored and checked by one form of the address; the SQL file converts existing ones. |
| G6 | The owner's "done" button and Stripe job payments had no status guard. | **Fixed** (with F08 and F09). |
| G7 | Job rescue's per-job cap is unsafe when two runs overlap. | **Open** (low risk). Two rescue runs at the same moment could each send one extra invitation. Runs are daily, so this is very unlikely. |
| G8 | The credit-expiry cron accepted calls when its secret was missing. | **Fixed.** |

## Test data created

None. This was a code review only.
