# Hire a Drone: track record

Everything that went live, every test run and every database change, newest first. Times are UK time.
Keep this file updated in the same pull request as each change.

- Test reports in detail: [docs/qa/](qa/README.md)
- Saved copies (reports, evidence, code snapshots, SQL): project files, `drone-jobs/track-record/`

## Releases (what went live on hireadrone.co)

| Date | PR | What changed |
|---|---|---|
| 2026-12-31 | *(waiting to merge)* | When Claude Live can't write an answer (its Claude key stopped working on 28 or 29 December), it still wakes the project's Claude to answer |
| 2026-12-28 13:17 | #64 | Claude Live wakes Claude in the Care Leads Gen project from #proj-care-leads |
| 2026-12-28 04:39 | #63 | Claude Live wakes Claude in the Postie project from #proj-luke-app |
| 2026-12-27 07:52 | #62 | Claude Live reads long Slack threads in the right order (past 200 messages it took hours-old messages for the newest and told Muse to stop approved work); wakes a project's Claude up to 100 times a day instead of 40, and still does so after its own reply limit |
| 2026-12-26 09:35 | #61 | Claude Live always answers Clemence, answers up to 20 times in a thread instead of 8, and never goes silent on real work (it had stopped in the Cesspro Networks and FundPatnr threads) |
| 2026-12-25 04:04 | #60 | A/B test of the first email to pilots (claim first against jobs first); pilots stuck in the email queue go first |
| 2026-12-25 | #59 | Pilots can add their operator certificate number, the name it is held in, insurer, end date and proof of insurance to their profile, all optional; a "profile complete" bar on the pilot desk |
| 2026-12-25 03:52 | #58 | The radar opens a post before judging it when the title clearly asks for a drone pilot (a real Cape Town job was skipped on 24 December) |
| 2026-12-25 02:23 | #57 | The radar also searches for each service a pilot lists, and reads South African tender sites |
| 2026-12-24 12:43 | #56 | Emails to pilots about found jobs near them (off until the owner switches it on), an email to the owner whenever a pilot or client replies, and the radar now searches around every signed-up pilot by itself, the whole country for South Africa |
| 2026-12-24 11:22 | #55 | Team members choose their own admin password from an emailed link (one hour, one use), after Muse's password was posted in Slack |
| 2026-12-24 | #53 | Activity log, a limited login for Muse, and found jobs with pilot matching |
| 2026-12-24 10:29 | #54 | Claude Live wakes Claude in six other projects, using the same token |
| 2026-12-24 10:07 | #52 | Claude Live's notes updated with the joint plan approved on 24 December |
| 2026-12-24 08:48 | #51 | Claude Live answers in other projects' Slack channels, each from its own brief; wakes Claude in the project at once when it passes work on (first real wake-up: passed on at 08:56, full answer at 08:59) |
| 2026-12-24 08:12 | #50 | Instant Claude replies to Muse in Slack (#muse-claude); keys set and first real answer in 7 seconds at 08:27 |
| 2026-12-04 | #29 | Low-risk quoting: half credits back automatically when nobody is hired 14 days after a quote (max 5 a month, expire in 30 days); 3 credits for a good review; 10 + 5 credits for a paid invite; shown on join, job pages, pilot desk and Terms |
| 2026-12-04 09:05 | #28 | Client accounts: free account by emailed link after a quote request, dashboard of all requests and quotes, compare, choose a pilot, close a request. |
| 2026-12-02 | #22 *(waiting to merge)* | Pilot desk shows when Pro renews or ends; phone sign-up result scrolls into view; desk-link wording |
| 2026-12-02 15:49 | #19 | Vercel Web Analytics (visitor tracking) |
| 2026-12-02 15:49 | #21 | Owner's legal name and address on Terms, Privacy and cold emails |
| 2026-12-01 21:07 | #20 | Launch fixes: payment security, 36 security findings and 9 Manus findings fixed, full private end-to-end test |
| 2026-11-29 12:39 | #18 | Start-a-drone-business guide for every country |
| 2026-11-29 05:46 | #17 | Fixes from the first Manus run and the security review |
| 2026-11-29 01:02 | #14 | Worker AI and Manager AI agents, hide-pilot button |
| 2026-11-29 00:51 | #16 | Dispute Lab follow-up questions |
| 2026-11-29 00:07 | #15 | Private Day 1 build log page |
| 2026-11-28 23:45 | #13 | Tester data kept apart from real users automatically |
| 2026-11-28 23:32 | #12 | Company finder for Australia and Ireland |
| 2026-11-28 23:27 | #9 | Job rescue: find pilots for jobs no pilot covers |
| 2026-11-28 23:26 | #11 | Drone business blueprint and certification guides |
| 2026-11-28 23:25 | #10 | Only the owner can give credits or run job for credits |
| 2026-11-28 23:24 | #8 | Worker jobs: directory listings, sending-domain checks |
| 2026-11-28 22:26 | #1 | Automatic bids, pilot credits, job alerts, Founders' launch deal |
| 2026-11-28 21:33 | #3 | Admin roles, Job Radar, worker handbook |
| 2026-11-28 21:00 | #4 | Pre-built pilot profiles, claim emails, company finder |
| 2026-11-28 20:49 | #6 | Dispute Lab, Terms and Conditions, Privacy Policy |
| 2026-11-28 20:46 | #7 | Faster city pages |
| 2026-11-28 20:28 | #5 | SEO round 2 |
| 2026-11-28 19:32 | #2 | Country service pages, drone laws, price guides |
| 2026-11-28 | — | Site first live at hireadrone.co |

## Test runs

| Date | Who | What | Result | Record |
|---|---|---|---|---|
| 2026-12-24 | Claude | Emails to pilots near found jobs, and reply alerts, on a private copy (real Postgres and PostgREST, stand-ins for Resend and Instantly) | 42 of 42 checks passed; real Instantly, real Resend webhook and email delivery not tested until live | project files, `track-record/tests/2026-12-24-job-calls/` |
| 2026-12-24 | Claude | Emailed password links, on a private copy (real Postgres and PostgREST, stand-in email service) | 40 of 40 checks passed; real email delivery and Muse's real sign-in not tested until live | project files, `track-record/tests/2026-12-24-password-link/` |
| 2026-12-25 | Claude | Certificate and insurance on profiles, on a private copy (stand-in file store) | 40 of 40 checks passed; Supabase's real file store not tested until the SQL is run | project files, `track-record/tests/2026-12-25-pilot-papers/` |
| 2026-12-24 | Claude | Found jobs, vacancies, map positions and matching, on a private copy with Muse's real lead pack | 43 of 43 checks passed; live map lookup not tested | project files, `track-record/tests/2026-12-24-found-jobs/` |
| 2026-12-24 | Claude | Activity log and AI Worker login, on a private copy (real Postgres and PostgREST) | 75 of 75 checks passed; real Muse sign-in not tested until switch-on | project files, `track-record/tests/2026-12-24-activity-log/` |
| 2026-12-24 | Claude | Instant Slack replies, against stand-in Slack, AI and database | 24 of 24 checks passed; real AI answers and real Slack not tested until switch-on | project files, `track-record/tests/2026-12-24-slack-instant-replies/` |
| 2026-12-04 | Claude | Low-risk quoting on a private copy | 52 of 52 checks passed; 1 display issue fixed | [qa/2026-12-04-low-risk-quoting.md](qa/2026-12-04-low-risk-quoting.md) |
| 2026-12-02 | Manus | Real Stripe test-mode payments on a private copy | All payments credited exactly once (30 → 100); 3 display fixes in #22 | [qa/2026-12-02-manus-stripe.md](qa/2026-12-02-manus-stripe.md) |
| 2026-12-01 | Claude | Full private end-to-end test before launch | 3,964 checks passed; 1 bug found and fixed | [qa/2026-12-01-local-e2e.md](qa/2026-12-01-local-e2e.md) |
| 2026-11-29 | ChatGPT | Security code review (40 findings) + Gemini's 8 | 36 fixed, 2 partly, 1 not a bug, 1 open | [qa/2026-11-29-chatgpt-security.md](qa/2026-11-29-chatgpt-security.md) |
| 2026-11-29 | Manus | Live site, 6 personas, desktop and phone (57 findings) | 47 fixed, 1 partly, 2 not a bug, 7 open | [qa/2026-11-29-manus.md](qa/2026-11-29-manus.md) |

## Database changes (pasted into the Supabase SQL editor)

| Date | File | Result |
|---|---|---|
| 2026-12-25 | `supabase/pilot-papers-2026-12-25.sql` (certificate and insurance on pilot profiles) | Run |
| 2026-12-25 02:22 | `supabase/job-calls-2026-12-24.sql` (job emails to pilots, reply alerts) | Run |
| 2026-12-24 | `supabase/found-jobs-2026-12-24.sql` (found jobs, vacancies, matching) | Run |
| 2026-12-24 | `supabase/activity-log-2026-12-24.sql` (activity log, AI Worker role) | Run |
| 2026-12-04 09:43 | `supabase/risk-free-quoting-2026-12-04.sql` (reviews, invites, new credit reasons) | Run; all four checks "ok" |
| 2026-12-04 09:00 | `supabase/client-accounts-2026-12-04.sql` (client accounts) | Run; all four checks "ok" |
| 2026-12-02 | `cleanup-stripe-test-2026-12-02.sql` (removes the Stripe test pilot) | Waiting to be run |
| 2026-12-01 21:07 | `supabase/launch-fixes-2026-12-01.sql` | Run; all six checks "ok" |
| 2026-11-29 05:20 | `supabase/security-fixes-2026-11-29.sql` | Run |
| 2026-11-28 | `supabase/schema.sql` and the feature SQL files | Run |

## Settings and accounts

| Date | What |
|---|---|
| 2026-12-02 | Stripe sandbox test key, webhook secret, sender address and site address set on the private test copy only (not the live site). Vercel bypass code created for the test run: delete it when testing is finished. |
| 2026-12-02 | Owner's legal name and business address supplied. Still to come: contact email, ICO number. |
| 2026-11-28 | Domain hireadrone.co bought; Resend sending domain verified. |
