# Google search ads

Everything for Hire a Drone's Google Ads, set up 4 December 2026.

| Piece | Where |
|---|---|
| Cookie banner (only when ads are on) | `src/components/CookieBanner.tsx` |
| Ad click capture + conversion events | `src/lib/ad-tracking.ts` (client), `src/lib/ad-attribution.ts` (server) |
| Conversions fired | quote request sent (`QuoteWizard`), pilot sign-up (`JoinForm`) |
| Data for the Google Ads script | `GET /api/ads/feed?key=ADS_FEED_KEY` (`src/app/api/ads/feed/route.ts`) |
| Database table | `supabase/google-ads-2026-12-04.sql` (`ad_attributions`) |
| Autopilot script (runs inside Google Ads, hourly) | `docs/ads/google-ads-script.js` |

## Switches (Vercel environment variables)

| Variable | What | Example |
|---|---|---|
| `NEXT_PUBLIC_GOOGLE_ADS_ID` | Turns everything on. Without it there is no banner, no Google tag and the privacy page says no ad cookies. | `AW-1234567890` |
| `NEXT_PUBLIC_GOOGLE_ADS_QUOTE_LABEL` | Conversion label for "Quote request sent" | `AbCdEfGhIjK` |
| `NEXT_PUBLIC_GOOGLE_ADS_PILOT_LABEL` | Optional label for "Pilot sign-up" | `LmNoPqRsTuV` |
| `ADS_FEED_KEY` | Random secret (24+ characters) the script sends to read `/api/ads/feed` | |

`NEXT_PUBLIC_*` values are built into the pages, so redeploy after changing them.

## Consent rules (UK PECR, checked 4 December 2026)

- Advertising cookies always need consent. The Data (Use and Access) Act 2025 added exemptions for statistics and functionality cookies, not advertising ([ICO, online advertising](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/how-do-the-rules-apply-to-online-advertising/)).
- So Google's tag is not loaded at all until the visitor presses Accept ("basic" consent mode). Accept and Reject are equal buttons. Ad personalisation is denied, so no remarketing.
- Ad click details (`gclid`, `utm_*`) are read from the address bar into memory only and sent with the quote request, so every ad-sourced request is counted on our side even when cookies are rejected. Nothing is stored on the device for it.

## What the script does

Hourly, only for campaigns whose name contains "Hire a Drone":

1. Creates the 5 ad groups, keywords, responsive search ads and negatives if missing, sets the campaign's URL suffix (`utm_*` with `{keyword}`), pauses any other ad group.
2. Replaces the campaign's locations with circles where 2+ verified, non-test pilots can reach (from the feed). No circle = campaign paused (label `HAD paused: no pilots`).
3. Pauses ad groups whose service no covered pilot offers.
4. Pauses everything at the monthly cap and restarts on the 1st.
5. Pauses keywords with 25+ pounds spend in 30 days and no job request (our count, not Google's).
6. Adds exact-match negatives for junk search terms (jobs, courses, toy drones...).
7. Emails a report at 8am and whenever it changes something.

It only restarts things it paused itself (tracked with `HAD paused:` labels), so a manual pause sticks.
