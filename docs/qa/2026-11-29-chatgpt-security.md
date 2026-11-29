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
| F03 | High | Signup gave control of a listing before the email address was proven. | **Partly fixed.** The private desk link is now only sent by email, never shown on the signup screen, so only the mailbox owner can manage the listing. Holding a listing back until the email is confirmed is still open (product decision). |
| F04 | High | A removed Management login kept access to private pages and refunds until its cookie expired. | **Fixed.** Every admin page and action rechecks the login against the database. |
| F05 | High | A storage error while checking files could delete evidence a party had attached. | **Fixed.** Any storage error stops the submission with a "try again" message and nothing is deleted. Only files the party left out are removed. |
| F06 | High | A pilot could open a dispute on a job they had no part in. | **Fixed.** Both sides must be linked to the job: matched, quoted, assigned, or invited through job rescue. |
| F07 | High | A made-up or repeated job request can spend real pilots' credits through automatic quotes. | **Open.** Needs a decision on confirming the client's email or phone before automatic quotes charge credits. |
| F08 | High | Job payment checkout trusts the current assignment and amount. | **Open.** Card payments are off; to fix before they go live. |
| F09 | High | Payment completion could be marked done while the credits were not added. | **Partly fixed.** The owner's "done" button now adds the credits first and only then marks the job done. The Stripe side is open until card payments go live. |
| F10 | High | One pilot could buy the one-time Founders' deal more than once. | **Open.** Card payments are off; to fix before they go live. |
| F11 | High | Late or unrelated Stripe events could give the wrong benefits. | **Open.** Card payments are off; to fix before they go live. |
| F12 | High | If expiring old credits failed, the quote went ahead anyway and could leave a negative balance. | **Fixed.** A quote now stops if expiry fails. Each automatic quote is tried on its own, so one failure does not stop the job being sent. |
| F13 | High | A quote or job is saved and charged even if every email about it fails. | **Open.** Needs a delivery queue with retries; bigger piece of work. |
| F14 | High | A permanent job link also allows billing and future alerts. | **Open.** Card payments are off; to fix before they go live. |
| F15 | High | Two admins approving at once could add two strikes or overwrite an appeal result. | **Partly fixed.** A decision, appeal upheld or appeal changed now only applies once; a second click does nothing and sends no emails. A database rule of one active strike per case is still open. |
| F16 | High | The 7-day reply deadline depends on a sweep the reviewer thought was not scheduled. | **Fixed.** The sweep is scheduled daily (the reviewer missed `vercel.json`), it now runs in batches until all overdue cases are done, and a reply sent after the deadline is refused at the time it is sent. |
| F17 | High | The admin's private appeal note was loaded into the public gallery data. | **Fixed.** The gallery only gets "upheld" or "changed". |
| F18 | High | Job rescue could show a business a precise address before it claimed. | **Fixed.** Rescue emails and claim pages only ever name the town; if the town cannot be told from the address, rescue does not run. |
| F19 | High | Test data was only kept apart in the main matcher. | **Fixed.** The public pilot directory view (needs the SQL file) and job rescue now also skip test data, so a test job never contacts a real business. |
| F20 | High | An unsubscribe can be confirmed while the cold-email tool keeps sending. | **Open.** Needs a retry when Instantly refuses the block. |
| F21 | High | Long lists are cut at 1,000 rows, so opt-outs and credit balances could be wrong. | **Fixed.** The do-not-contact list, the import duplicate check and all credit balance and expiry reads now read every page. |
| F22 | High | Evidence files are trusted to be what the uploader says they are. | **Open.** Needs file-type checks on upload. |
| F23 | Medium | Job rescue treats a found business as invited. | **Open.** |
| F24 | Medium | Job rescue limits can drift between runs. | **Open.** Same work as Gemini #7. |
| F25 | Medium | Job rescue can recreate a removed or opted-out business. | **Open.** |
| F26 | Medium | A source link alone passes the Canada and Australia outreach check. | **Open.** |
| F27 | Medium | Suspension was checked differently in different places. | **Fixed** for quoting: a suspended or unverified pilot can no longer quote or take a free job from an old link. |
| F28 | Medium | New case links leave older ones working. | **Not a bug** for now. Each email has its own private link to the same case on purpose; the Manus run logged the same thing (finding 40). |
| F29 | Medium | Outgoing requests accept addresses beyond the intended providers. | **Open.** |
| F30 | Medium | Re-running the database setup file could fail on valid data. | **Fixed.** The setup file's checks now use the final lists of values. |
| F31 | Medium | Job coordinates can disagree with the country; custom jobs reach few pilots. | **Open.** |
| F32 | Medium | The Founders' deal clock can start on a failed alert. | **Open.** The deal is hidden while card payments are off (Manus finding 08), so the clock does not start at all for now. |
| F33 | Medium | Cron retries repeat reminders; month-end dates drift. | **Open.** Mostly payment dates; to fix before card payments go live. |
| F34 | Medium | Job payments change agreed prices with minor units. | **Open.** Card payments are off; to fix before they go live. |
| F35 | Medium | Retired domains and other workers' records could be changed through other buttons. | **Fixed** for domains: retired domains cannot be changed, and only managers can clear a live domain. Radar records are open. |
| F36 | Medium | Per-server limits do not cap shared costs. | **Open.** |
| F37 | Medium | Next.js 14 is an older release line. | **Open.** Upgrade is its own piece of work. |
| F38 | Medium | A WhatsApp STOP could be lost or applied to one profile only. | **Fixed.** STOP and START apply to every profile with that number, and a failed write makes WhatsApp retry. |
| F39 | Medium | An owner's credit adjustment could run twice on retry. | **Open.** To fix before card payments go live. |
| F40 | Low | Asking for a new desk link stops the old one before the new one arrives. | **Open.** |

## Gemini's earlier findings (re-checked by this review)

| # | Finding | Status |
|---|---|---|
| G1 | A client could open a dispute against a pilot not on their job. | **Fixed** (with F06). |
| G2 | The WhatsApp webhook accepted unsigned requests when its secret was missing. | **Fixed.** It refuses all requests until the secret is set. |
| G3 | Workers could clear a sending domain. | **Fixed** (with F35). |
| G4 | A suspended pilot could still quote from an old job link. | **Fixed** (with F27). |
| G5 | Email aliases (name+x@, Gmail dots) could dodge a client suspension. | **Fixed.** Strikes are stored and checked by one form of the address; the SQL file converts existing ones. |
| G6 | The owner's "done" button and Stripe job payments had no status guard. | **Partly fixed** (with F09): the owner's button is fixed; Stripe is open until card payments go live. |
| G7 | Job rescue's per-job cap is unsafe when two runs overlap. | **Open** (with F24). |
| G8 | The credit-expiry cron accepted calls when its secret was missing. | **Fixed.** |

## Test data created

None. This was a code review only.
