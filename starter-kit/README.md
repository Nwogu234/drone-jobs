# Project starter kit

A ready-to-deploy Next.js + Neon (Postgres) + Stripe + Resend site that carries over what Hire a Drone
built and learnt: the security fixes, payments and credits, email, admin sign-in, SEO basics, the
outside-AI testing routine and the track-record habit. Drone-specific parts are removed; names,
prices and wording live in one file, `src/config/kit.ts`.

**Start here: [PLAYBOOK.md](PLAYBOOK.md)** (accounts, keys, SQL to paste, in order).

## What is inside

| Area | Files | From Hire a Drone |
|---|---|---|
| Database security | `src/lib/db.ts`, `sql/04-app-role.sql`, `sql/90-security-check.sql` | Server-only database access with a least-privilege login (the Neon version of Hire a Drone's app-secret + row level security model, F01); shared rate limit, outbox and sent notices (F13, F33, F36) |
| Customers and credits | `sql/02-accounts-and-credits.sql`, `src/lib/credits.ts` | Credit ledger, locked spending, expiring free credits |
| Card payments | `src/lib/stripe.ts`, `src/app/api/stripe/webhook`, `src/app/api/credits/checkout` | Webhook hardening (F08–F11, F14), credit packs, monthly subscription, billing portal, auto refund |
| Email | `src/lib/email.ts`, `src/app/api/cron/outbox`, `src/app/api/unsubscribe` | Resend sending, retry outbox, one-click unsubscribe, legal footer |
| Admin | `src/lib/admin-auth.ts`, `src/app/admin`, `sql/03-admin-team.sql` | Owner / manager / worker roles, signed cookies, shared sign-in limit, setup checklist |
| Private links | `src/lib/signed-link.ts`, `src/app/account` | Password-free customer pages from signed email links |
| SEO | `src/app/sitemap.ts`, `robots.ts`, `layout.tsx`, `src/lib/indexnow.ts`, `next.config.mjs` | Verification codes, IndexNow ping, old-address redirect, security headers |
| Testing | `src/lib/test-data.ts`, `sql/99-cleanup-test-data.sql`, `docs/OUTSIDE-TESTING.md` | Tester data separated in code; Manus and ChatGPT/Gemini protocols |
| Records | `docs/TRACK-RECORD.md`, `docs/qa/README.md` | Track record of every release, test and database change |
| Rules | `docs/SECURITY.md`, `docs/GROWTH-ENGINE.md` | 25 security rules; the growth plan (scoreboard, SEO, directories, Job Radar, cold email) |

## For Claude: starting a new project from this folder

1. Copy this folder's contents to the root of the new repository (keep `.env.example`, `.gitignore`, `.eslintrc.json`).
2. Edit `src/config/kit.ts`: name, tagline, description, `cookiePrefix`, credit packs, subscription, `TEST_PREFIX` if wanted.
3. `npm install && npm run typecheck && npm run lint && npm run build` must pass.
4. Rename `accounts` everywhere (SQL + `src/`) only if the project has a better word; otherwise keep it.
5. Hand the owner PLAYBOOK.md steps 2 to 7 with links. The owner pastes the SQL into Neon's SQL Editor (or, if the owner asks, Claude runs it with the Neon connector).
   Never use the `neondb_owner` connection string in Vercel: only `app_user`'s.
6. Start `docs/TRACK-RECORD.md` and save a copy to project files.

Checked on 4 December 2026 against a local Postgres 16 copy set up like Neon: type check, lint and
production build pass; every SQL file runs twice without errors; `app_user` is refused when it tries
to change or delete credit history, delete customers, create or drop tables; the security check flags
a login with owner powers. End to end through the Neon driver: checkout, credit pack payment, a
repeated payment (not counted twice), a wrong amount and a live-mode event on a test site (both
refused), monthly subscription credits, old vs current subscription cancellation, unsubscribe,
team sign-in, the email retry job and credit expiry all behave correctly.
