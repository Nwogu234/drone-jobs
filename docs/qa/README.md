# Outside test runs (AI testers)

Every time an outside AI (Manus, ChatGPT, Gemini or another chatbot) tests the site or reviews the code, add one file here:

`docs/qa/<date>-<tool>.md`, for example `2026-11-29-manus.md`.

Each file records:

1. **What was tested**: the live site or the code, the date and time (UTC), and the exact commit that was live or reviewed. For a live test, the commit is whatever `main` was deployed at the time; `git log --format='%h %ad %s' --date=iso` shows when each pull request went live.
2. **How**: the tool, the protocol it followed (see the testing protocol doc linked from project memory), and anything it could not test.
3. **Findings**: one row per finding, with the tester's ID, severity, a one-line summary and a **status**:
   - **Fixed** (name the pull request),
   - **Not a bug** (say why, for example "test data is hidden on purpose"),
   - **Open** (say what it is waiting on, for example "needs the owner's decision").
4. **Test data created**, so it can be cleaned up.

Rules:

- Never paste secrets, admin passwords, private links (pilot desk, lead, case links) or real people's details into these files. Job and case references (DJ-..., DL-...) are fine.
- Keep the tester's raw report out of the repo. Summarise it here.
- When a later pull request fixes an **Open** row, update its status in the same pull request.

## Runs so far

| Date | Tool | What | Commit(s) tested | Findings | Fixed | File |
|---|---|---|---|---|---|---|
| 2026-11-29 | Manus | Live site, 6 personas, desktop and phone | `f728c07` to `600e5ce` | 57 | 47 fixed, 1 partly fixed, 2 not a bug, 7 open | [2026-11-29-manus.md](2026-11-29-manus.md) |
| 2026-11-29 | ChatGPT | Code review (security), plus Gemini's 8 earlier findings | `ad79722` (code export) | 40 + 8 | 36 fixed, 2 partly fixed, 1 not a bug, 1 open; Gemini: 7 fixed, 1 open | [2026-11-29-chatgpt-security.md](2026-11-29-chatgpt-security.md) |
| 2026-12-01 | Claude | Local end-to-end run before launch (private copy, fake Stripe and email) | launch-fixes branch | 1 bug | 1 fixed | [2026-12-01-local-e2e.md](2026-12-01-local-e2e.md) |
| 2026-12-02 | Manus | Stripe test-mode payments on a private preview | `e6bf4e5` | 6 | 3 fixed, 3 not a bug | [2026-12-02-manus-stripe.md](2026-12-02-manus-stripe.md) |
| 2026-12-04 | Claude | Client accounts and quotes dashboard, local end-to-end (private copy, fake email) | `claude/project-thread-l86zf3` | 0 bugs | 40/40 checks pass | [2026-12-04-client-accounts.md](2026-12-04-client-accounts.md) |
| 2026-12-09 | Claude | Profile and settings pages for every account, local end-to-end (private copy, fake email and Stripe) | `claude/project-thread-a1l8pe` | 1 issue | 1 fixed, 124/124 checks pass | [2026-12-09-profile-settings.md](2026-12-09-profile-settings.md) |
