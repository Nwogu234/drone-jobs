# Testing with outside AIs

Hire a Drone was tested by three outside AIs before launch. Together they found 100+ issues,
including the worst security bug (F01). Do this for every project before taking real money.

| Run | Tool | Tests | When |
|---|---|---|---|
| 1 | ChatGPT or Gemini | Security code review | Before launch, and after any payment change |
| 2 | Manus | The live site, as several kinds of real users, on desktop and phone | Before launch, then monthly |
| 3 | Claude | A private end-to-end run with a fake Stripe and fake email | Before switching Stripe to live |

## Run 1: code review prompt (paste into ChatGPT or Gemini with the code export)

Claude makes the code export (a .txt or .zip) and saves it to project files.

> You are a senior security reviewer. Review this Next.js + Neon Postgres + Stripe + Resend app.
> Focus on: database access (is it server-only? does the app_user role in sql/04-app-role.sql have
> more rights than it needs? any SQL built from strings?); Stripe webhook (signature, replay, livemode, amount checks, idempotency,
> old-subscription events); credits (double spending, race conditions); admin sign-in (roles,
> rate limits, cookie signing); signed links (forgery, reuse, expiry); input validation and HTML
> or prompt injection; email (unsubscribe, legal footer). Number each finding F01, F02… with
> severity (critical/high/medium/low), file and line, a one-line attack scenario, and the fix.
> Do not report style issues.

## Run 2: Manus live-site test, safety rules (paste at the top of the Manus brief)

> Safety rules, follow exactly:
> 1. Never pay with a real card. Only use Stripe test cards on a test-mode site if told to.
> 2. Every name you type starts with "TEST QA" (the site hides these from real users automatically).
> 3. Use disposable email inboxes and the phone number +44 7700 900123 (a reserved test number).
> 4. Never open /admin unless given a separate Worker login.
> 5. Never contact real customers or businesses, and never submit anything that emails real people.
> 6. Report each finding with an ID (M01…), the page, steps, what you expected, what happened, a screenshot.

Then list the personas (new visitor, buyer, seller, returning customer, phone user) and what each
should try. When Manus finishes, Claude logs it in `docs/qa/` and runs
`sql/99-cleanup-test-data.sql` (step 1 to look, step 2 to delete).

## Run 3: Claude's private end-to-end run

Claude runs a private copy with `STRIPE_API_BASE` and `RESEND_API_URL` pointing at fake servers,
so every payment and email path can be tested with no real money or emails.

## Afterwards

Each run gets `docs/qa/<date>-<tool>.md` (see `docs/qa/README.md`), each fix names its pull
request, and `docs/TRACK-RECORD.md` gets a line. A copy goes to the project files `track-record` folder.
