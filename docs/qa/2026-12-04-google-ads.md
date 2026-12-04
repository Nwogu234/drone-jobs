# Google Ads tracking test, 4 December 2026

Production build (`next build`, passed) run locally with a test ID `AW-1234567890` and label `testLabel`. Browser: Chromium via Playwright. Google's servers were blocked so nothing reached Google; the quote API was answered by the test so no real request was saved.

| Check | Result |
|---|---|
| Landing on `/uk/roof-inspection?gclid=TESTCLICK&utm_medium=cpc&utm_term=drone roof survey` shows the cookie banner (phone width) | Pass |
| Google's tag is NOT requested before a choice | Pass |
| Accept loads the tag with ad personalisation and analytics denied | Pass |
| Choice is remembered after reload; "Cookie settings" link in the footer | Pass |
| Quote request sends `{gclid, source, medium, campaign, adGroup, keyword, landing}` to `/api/briefs` | Pass |
| After a sent request, one `conversion` event with `send_to AW-1234567890/testLabel` and `transaction_id` = request reference | Pass |
| `/api/ads/feed` without the key answers 401 | Pass |
| Privacy page lists the Google Ads cookies only when the ID is set | Pass |
| Type check, lint | Pass |
| Script: valid JavaScript; all headlines 30 characters or fewer, descriptions 90 or fewer | Pass |

Not tested here: the feed against the real database (needs the SQL run) and the script inside a real Google Ads account (needs the account). The script's first run should be done with Preview, which changes nothing.
