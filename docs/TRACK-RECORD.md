# Hire a Drone: track record

Everything that went live, every test run and every database change, newest first. Times are UK time.
Keep this file updated in the same pull request as each change.

- Test reports in detail: [docs/qa/](qa/README.md)
- Saved copies (reports, evidence, code snapshots, SQL): project files, `drone-jobs/track-record/`

## Releases (what went live on hireadrone.co)

| Date | PR | What changed |
|---|---|---|
| 2026-12-04 | #29 | Low-risk quoting: half credits back automatically when nobody is hired 14 days after a quote (max 5 a month, expire in 30 days); 3 credits for a good review; 10 + 5 credits for a paid invite; shown on join, job pages, pilot desk and Terms |
| 2026-12-04 09:05 | #28 | Client accounts: free account by emailed link after a quote request, dashboard of all requests and quotes, compare, choose a pilot, close a request. |
| 2026-12-04 | #27 (in review; not part of the live site) | Starter kit for new projects in `starter-kit/` (Neon database, switched from Supabase at the owner's request): security, payments and credits, email, admin roles, SEO and outside-AI testing made generic, plus a setup playbook. Copy: project files `starter-kit/` (zip + PLAYBOOK.md) |
| 2026-12-02 | #25 (in review, NOT live yet) | First-visit guide: "First time here?" tour offer on home, join and pilot desk; pilot path on home hero; pilot desk "Start here" list; "What happens next" for clients after sending a brief. Screenshots: `previews/first-visit-guide/` |
| 2026-12-02 | #22 (live 16:41 UK, 699d5d8) | Pilot desk shows when Pro renews or ends; phone sign-up result scrolls into view; desk-link wording |
| 2026-12-02 | #24 (live ~16:59 UK, 6c8d3da) | Terms and Privacy show contact email dispatch@hireadrone.co; ICO line hidden (fee deferred) |
| 2026-12-02 | #23 (merged 16:50 UK, other thread) | Fix duplicate vercel.app copy of the site and sitemap dates |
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
| 2026-12-04 | Claude | Full end-to-end test of every flow before launch + live checks | 192 of 192 checks passed; 0 bugs | [qa/2026-12-04-full-e2e.md](qa/2026-12-04-full-e2e.md) |
| 2026-12-04 | Claude | Low-risk quoting on a private copy | 52 of 52 checks passed; 1 display issue fixed | [qa/2026-12-04-low-risk-quoting.md](qa/2026-12-04-low-risk-quoting.md) |
| 2026-12-02 | Manus | Real Stripe test-mode payments on a private copy | All payments credited exactly once (30 → 100); 3 display fixes in #22 | [qa/2026-12-02-manus-stripe.md](qa/2026-12-02-manus-stripe.md) |
| 2026-12-01 | Claude | Full private end-to-end test before launch | 3,964 checks passed; 1 bug found and fixed | [qa/2026-12-01-local-e2e.md](qa/2026-12-01-local-e2e.md) |
| 2026-11-29 | ChatGPT | Security code review (40 findings) + Gemini's 8 | 36 fixed, 2 partly, 1 not a bug, 1 open | [qa/2026-11-29-chatgpt-security.md](qa/2026-11-29-chatgpt-security.md) |
| 2026-11-29 | Manus | Live site, 6 personas, desktop and phone (57 findings) | 47 fixed, 1 partly, 2 not a bug, 7 open | [qa/2026-11-29-manus.md](qa/2026-11-29-manus.md) |

## Database changes (pasted into the Supabase SQL editor)

| Date | File | Result |
|---|---|---|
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

## Saved versions (full code snapshots, in `versions/`)

| Date | File | What it is |
|---|---|---|
| 2026-12-02 | hire-a-drone-2026-12-02-ae60081-live.zip | Live site before PR #22 |
| 2026-12-02 | hire-a-drone-2026-12-02-699d5d8-live-pr22.zip | Live site after PR #22 |
| 2026-12-02 | hire-a-drone-2026-12-02-6c8d3da-live-pr24.zip | Live site after PR #23 and #24 |
| 2026-12-04 | hire-a-drone-2026-12-04-07fd603-live-pr29.zip | Live site after PR #28 and #29 (current, fully tested 4 Dec) |
