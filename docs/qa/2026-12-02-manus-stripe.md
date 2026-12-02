# Stripe test-mode payments (Manus), 2 December 2026

- **What:** real Stripe sandbox checkout and billing portal, on the private Vercel preview of branch `claude/project-thread-11zrw2` (commit `e6bf4e5`, same code as `main` after PR #21). Test cards only; no real money.
- **How:** Manus followed a written plan: pilot sign-up, declined card, successful pack, 3D Secure pack, Founders' deal if offered, Pro, cancel in the billing portal, double clicks, refreshes and Back/Forward on every payment. Claude then checked the credit ledger in the database.
- **Not covered:** a Pro renewal (needs a month to pass), the Founders' deal (not offered to test pilots, by design), job-for-credits payments (needs a job, and the preview shares the live database).

## Results

The ledger matched Manus exactly, each row once: 30 welcome, +20 pack (card 4242), +20 pack (3D Secure card), +30 Pro first month = 100. The declined card added nothing. After cancelling, Pro stays on and the subscription is kept, so it switches off when Stripe ends it on 2 January 2027.

| # | Finding | Status |
|---|---|---|
| S1 | Welcome email did not arrive on the preview. | **Not a site bug.** The preview had no sender address set, so it used Resend's sample sender, which Resend refuses for other inboxes. The email waited in the retry queue as designed. Preview now uses the live sender. |
| S2 | The desk does not say whether Pro renews or ends, before or after cancelling. | **Fixed** in the follow-up PR: "Pro Verified is active. It renews on …" or "… active until …. Renewal is off". |
| S3 | On phone, after sign-up the page stayed at the footer. | **Fixed** in the follow-up PR: the result scrolls into view. |
| S4 | Stripe's billing portal was slow and blank for minutes in test mode. | **Not a site bug.** Stripe-hosted page; worked in the end. Recheck once in live mode. |
| S5 | Founders' deal not offered. | **Not a bug.** Test pilots never get it, and its 7-day clock only starts at a pilot's first delivered job alert. |
| S6 | New desk link page said the old link had stopped working. | **Fixed** in the follow-up PR: the old link keeps working until the new one is opened (since PR #20). |

## Test data created

Pilot "TEST MANUS Stripe Pilot" (`had8578e0@euploading.com`) and its Stripe sandbox customer and subscription. Removed with `cleanup-stripe-test-2026-12-02.sql` (pasted by the owner).
