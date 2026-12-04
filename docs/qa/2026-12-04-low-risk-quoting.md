# Low-risk quoting: local end-to-end test, 4 December 2026

- **What:** half refunds of quote credits when nobody is hired, credits for good reviews and paid invites (branch `claude/project-thread-kg0usk`). Run against a private copy of the site and database inside the build machine. Nothing touched the live site, the live database, Stripe or real email.
- **How:** `next build` + `next start`, with the app's clock moved 20 days forward so 14-day refunds could be tested today. Local Postgres 16 built from every file in `supabase/`, ending with `risk-free-quoting-2026-12-04.sql` (run twice to prove it is safe to re-run). A small stand-in for the Supabase API ran every query as the public role with the app secret, so the real row level security rules applied. Email went to a fake mail server; Stripe events were signed locally with a test secret. Playwright checked the pages on an iPhone 13 screen and desktop.
- **Not covered:** real email delivery, a real Stripe payment, the live database (the SQL must be run there first).

## The rules tested (amounts in `src/config/credits.ts`)

| Rule | Amount |
|---|---|
| Client hired nobody 14 days after a quote | Half the quote's credits back, automatically (rounded up) |
| Most refunds per pilot | 5 in any 30 days (a quote over the limit is never refunded later) |
| Refunded and earned credits | Expire after 30 days, spent first |
| Client chooses a pilot after their quote was refunded | Refund taken back; owner emailed |
| 4 or 5 star review from the client who chose the pilot | 3 credits (most 3 a month; not for the pilot's own email/phone) |
| Invited pilot's first payment | Inviter 10 credits, new pilot 5 extra (inviter most 5 a month; not for self-invites) |

## Results: 52 of 52 scripted checks passed, plus page checks

| Area | Checks | Result |
|---|---|---|
| Closing a request refunds nothing on the spot; pilots told half comes back after 14 days | 4 | Pass |
| Daily job: 14+ day old quotes on closed and open requests refunded by half, emails sent; hired jobs, 8-day-old quotes and pre-4-Dec quotes untouched; second run does nothing; needs the cron secret | 11 | Pass |
| Late hire takes the chosen pilot's refund back once; other pilot keeps theirs | 3 | Pass |
| Monthly cap of 5 refunds; capped quote never refunded later; 30-day expiry | 3 | Pass |
| Client nudge at day 7 ("Did you choose a pilot?") and review request at day 5 after choosing | 2 | Pass |
| Reviews: not before the job (24 h), 1-5 only, once per job, closed jobs refused, 3 credits with 30-day expiry, email to pilot, dashboard shows it | 12 | Pass |
| Review abuse: self-review earns nothing, another client's job refused, 4th reward in 30 days refused, cross-site and signed-out posts refused | 5 | Pass |
| Invites: link on pilot desk, join page shows bonus, invite recorded, first payment pays 10 + 5, repeat and second payment pay nothing, both emailed, self-invite (same phone) not recorded | 9 | Pass |
| Public key alone cannot read or write the three new tables | 3 | Pass |
| Pages on phone: no sideways scroll, no script errors (one 404 for the analytics script, which only exists on Vercel) | 1 | Pass |

One issue found and fixed during the test: the "rate your pilot" box decided in the browser whether rating was open yet, which could differ from the server. It is now decided on the server.

## Test data created

None outside the build machine. The private copy was thrown away.
