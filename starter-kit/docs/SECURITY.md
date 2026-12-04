# Security rules (learnt on Hire a Drone)

Every rule here comes from a real finding in Hire a Drone's outside reviews (ChatGPT F01 to F40,
Gemini #1 to #8, Manus runs). The kit already follows them. Keep following them as the project grows:
Claude checks new code against this list before each pull request.

## The database

1. **The public key is public.** It is inside every web page. It must never be enough to read or
   write private data. Every table has row level security on, and every rule checks
   `private.is_server()` (the app secret). *Hire a Drone F01: anyone could add a pilot with free Pro dates.*
2. **New table = paste the RLS block** (copy one from `03-accounts-and-credits.sql`) and re-run
   `supabase/90-security-check.sql`. Every line must say `ok`.
3. **Prefer the app secret over the service_role key** in Vercel. If a key leaks, the app secret can
   be changed with one SQL file; the service_role key opens everything.
4. **Money and credits are a ledger.** Never update a balance; add a row. External ids
   (Stripe session, invoice) are unique, so nothing is counted twice.
5. **Anything two people can click at once is one locked database step** (`spend_credits`,
   advisory locks, unique indexes). *Hire a Drone F15: two admins approving at once gave two strikes.*

## Payments

6. **Prices come from the server**, never from the browser. The webhook checks the amount paid
   again against `config/kit.ts` before giving anything. *F08.*
7. **Webhook signature first**, with a 5-minute replay window, in constant time.
8. **Test events never act on the live site** (livemode must match the key). *F11.*
9. **A failed database step returns 500** so Stripe retries; every step is safe to repeat. *F09.*
10. **Old subscriptions cannot switch off new ones** (store the current subscription id). *F11.*
11. **One-off offers are checked once more in the webhook**; a second purchase is refunded
    automatically (`refundPayment`). *F10.*
12. **Payment links expire** with the offer (`expires_at` on Checkout). *F10.*

## Sign-in and links

13. **Owner password lives only in Vercel** (`ADMIN_PASSWORD`), never in the database, so no team
    member can remove the owner. Team members get roles with the fewest permissions they need.
14. **Removing or demoting someone signs them out at once** (`session_version`).
15. **Sign-in and anything that costs money is rate limited across all servers** (`sharedRateLimit`). *F36.*
16. **Private links are signed** (`signLink`) with a purpose, so an unsubscribe link cannot buy
    credits. Links from emails expire for risky actions. *F14, F40.*
17. **Passwords and secrets are compared in constant time** and stored as scrypt hashes.

## Data and email

18. **Validate and trim every input** (`lib/validation.ts`), escape everything put into emails
    (`escapeHtml`). *Prompt injection and HTML injection findings.*
19. **One form of an email address** for matching (`canonicalEmail`), so `name+x@` or Gmail dots
    cannot dodge a ban. *Gemini #5.*
20. **Every marketing or alert email** has the legal footer, a one-click unsubscribe link and
    the `List-Unsubscribe` headers, and is checked against `email_suppressions` first.
21. **Failed emails go to the outbox** and are retried daily; reminders are keyed in
    `sent_notices` so they go once. *F13, F33.*
22. **Outside testers' data is separated in code** (names starting `TEST QA`), never by a manual
    step someone must remember. *Owner's rule after the first Manus run.*

## Site

23. **Security headers on every page** (`next.config.mjs`), private pages `noindex`, `/admin`,
    `/api/` and `/account` blocked in `robots.ts`.
24. **No secrets in the repository**, in project files, in test reports or in chat. `.env*` is ignored by git.
25. **Never paste private links** (customer desks, case links) into reports; references are fine.
