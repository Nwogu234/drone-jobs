# Mobile design

The phone version is its own design, not the desktop layout stacked into one column. It follows
the `mobile-design` skill and is measured at 375x812 with the skill's `mobile-check.mjs`.

## First screen (every page)

Headline, one short line, one button. Nothing else sits above the button.

| Page | Phone headline | Phone line | Button |
| --- | --- | --- | --- |
| `/` | 3 quotes from licensed, insured drone pilots in 30 minutes | Local pilots quote you directly. You pay the pilot, not us. | Get my 3 quotes |
| `/[country]` | Drone pilots in {country} | 3 quotes from {regulator} licensed, insured pilots. Free to request. | Get my 3 quotes |
| `/[country]/[city]` | Drone pilots in {city} | same | Get my 3 quotes |
| `/[country]/[city]/[service]` | {service short name} in {city} | same | Get my 3 quotes |
| `/join` | Claim 1 of 25 Founding Pilot spots | 25 free spots per country. 0% commission. You keep 100%. | Claim my free spot |
| `/pilots` | Licensed, insured drone pilots | Pick a pilot below, or tap for 3 free quotes. | Get my 3 quotes |

Both copy variants live in the markup (`sm:hidden` and `hidden sm:inline`). No fact, number or
qualification differs between the phone and desktop wording.

## Hero visual: drop

There is no hero image. The quote wizard is the product, so it sits directly under the button and
its top peeks in at the bottom of the first screen as the cue to scroll.

## What moved on phones

- **Kicker and breadcrumb**: the kicker is dropped. The breadcrumb moves below the hero.
- **Country switcher chips**: dropped from the hero. Step 1 of the wizard is the country switcher.
- **Regulator, insurance and price tiles, popular cities**: moved below the wizard.
- **Header**: logo and one menu button, not sticky. The header's Get Quotes button is hidden
  because the hero button does that job. The menu is full width with 52px rows and closes on
  tap and on Escape.

## Phone forms per section

| Section | Desktop | Phone |
| --- | --- | --- |
| Services (home) | 3-column cards with a summary | compact cards: icon, short name, turnaround, pricing link |
| Country directory (home) | 4-column cards with city chips | expandable list, one row per country, cities 2-up inside |
| Price guide (SEO pages) | table | stacked price cards |
| Cities (country pages) | 3-column cards with 5 service links each | expandable list, one row per city |
| Explore links | inline link lists | 44px tap rows |
| Footer | 4 columns | stacked, countries 2-up, 44px tap rows |
| Join page | pitch on the left, form on the right | headline and button, then the form, then benefits and Pro |

## Sizes

- H1 34px, line-height 1.1, at most 4 lines. Body 16px.
- Type floor: nothing below 14px on phones (`text-xs` and `text-[11px]` are lifted to 14px under 640px).
- Inputs and selects 16px and 48px tall, so iOS does not zoom. `type`, `inputMode` and
  `autoComplete` are set on email, phone, name and postcode fields.
- Buttons 52px minimum, hero buttons 56px and full width.
- Tap targets 44px or more for links in lists, chips, radio and checkbox rows.
- Section padding is 24px on phones against 40px on desktop.

## Check results (375x812)

`node mobile-check.mjs <urls> --out <dir> --cta "[data-primary-cta]"` on `/`, `/uk`,
`/ca/toronto`, `/uk/enfield/roof-inspection`, `/join` and `/pilots`: **0 FAIL, 6 FLAG**.

Flags recorded with reasons:

- **Next section peeks in** (home and the three SEO pages). The script counts top-level sections
  in the markup, and the wizard lives inside the hero section so that it can sit beside the
  headline on desktop. On screen the wizard card does peek in under the button.
- **Form fields over 6** (quote wizard 7, join form 18). The script counts every radio and
  checkbox. The wizard shows at most 3 fields per step. The join form asks for what radius
  matching and licence checks need: country, business, name, email, WhatsApp, city, postcode,
  radius, licence number, certification, services, gear, portfolio and the insurance confirmation.

## Departures from the skill

- **Programmatic headlines** are not broken by hand, because there are 314 of them. They use
  `text-wrap: balance`. The home, join and directory headlines have hand-set line breaks.
- **No `copy/hero.md`, `journeys/` or `design/style.md` inputs** exist in this project, so the copy
  table and decisions above stand in for them.
- **Admin dashboard** is an internal desktop tool and was not redesigned for phones beyond the
  shared input and button sizes.
- **Real-phone check**: not done yet. Check on an iPhone and an Android phone, in daylight and at
  night, before launch.

## Country picker (changed 2026-11-28)

The 8 country buttons were replaced with one native select so the list can grow to any number of countries. It is pre-set to the visitor's detected market, groups the launch markets first ("Instant matching") and every other country below ("we check our network"), and uses the phone's own picker (16px text, 48px tall). Other countries show "Quote on request" instead of prices because there is no local price guide. The desktop hero's row of country pills was removed for the same reason.

## Dispatch desk personality (added 2026-11-28)

See `design/voice.md` for the full direction. Phone decisions:

- **First screen is unchanged**: headline, one line, one button. The dispatch desk map is not a hero image on phones. It sits below the quote wizard, 256px tall.
- **Nearest cover** is a text line under the map on phones, because the on-map panel would cover the country outline at 375px.
- **Job ticket** sits inside the wizard above the Continue button, two columns, values wrap instead of truncating. It replaces the estimate box and the step 4 summary, so the wizard is no taller than before.
- **Dispatch log** scrolls into view after sending. Motion switches off under reduced motion.
- **Service artwork** is a 64x48 thumbnail in the compact phone cards and a full banner from 640px up.
- **Licence cards**: the round verified stamp is desktop only. Phones show the plain "Verified" badge so the text stays at 14px.
- Check after these changes: **0 FAIL, 6 FLAG**, the same six flags with the same reasons as above.
