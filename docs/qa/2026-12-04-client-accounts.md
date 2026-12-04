# Client accounts: local end-to-end test, 4 December 2026

- **What:** the new client accounts and quotes dashboard (branch `claude/project-thread-l86zf3`), run against a private copy of the site and database inside the build machine. Nothing touched the live site, the live database or real email.
- **How:** `next build` + `next start`. Local Postgres 16 built from every file in `supabase/` in order, ending with `client-accounts-2026-12-04.sql` (run twice to prove it is safe to re-run). A small stand-in for the Supabase API ran every query as the public role with the app secret header, so the real row level security rules applied. Email went to a fake mail server. A script played the client, three pilots and a stranger; Playwright checked the pages on desktop and an iPhone 13 screen.
- **Not covered:** real email delivery, the live database (the SQL must be run there first).

## Results: 40 of 40 scripted checks passed, plus 6 manual checks

| Area | Checks | Result |
|---|---|---|
| Quote request emails carry a private dashboard link (confirmation, instant quotes, hand-written quotes) | 4 | Pass |
| First open of the link creates the account, pre-filled from the request, with a one-step welcome | 3 | Pass |
| Older requests from the same email show on the dashboard; other clients' requests never do | 3 | Pass |
| Compare: lowest price, nearest, newest; labels on the best quotes | 1 | Pass |
| Choose a pilot: chosen pilot gets client details, others told, client gets pilot details, no double choice | 6 | Pass |
| A pilot cannot spend credits quoting on a job the client already decided; job page says so | 3 | Pass |
| Close and reopen a request | 2 | Pass |
| Security: stranger's account, signed out, forged cookie, cross-site post, quote from another job | 6 | Pass |
| Sign-in page: unknown email gets the same answer and no email; expired and made-up links refused | 7 | Pass |
| Sign out, and sign out everywhere | 2 | Pass |
| Profile save | 1 | Pass |
| Public key alone cannot read or write the new tables (row level security) | 3 | Pass |
| Before the SQL is run: quote requests still work, emails fall back to the sign-in page | 1 | Pass |
| Pages on desktop and phone: no sideways scroll, no script errors (one 404 for the analytics script, which only exists on Vercel) | 2 | Pass |

## Test data created

None outside the build machine. The private copy was thrown away.
