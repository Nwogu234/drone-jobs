# Voice and personality

Hire a Drone is a dispatch desk. A visitor is not filling in a form: they are sending out a job and
watching it go. Everything on the site should feel like a calm, competent dispatcher is handling it.

## Voice

- Short, calm, confident. State what happened or what happens next.
- Use the dispatch words: brief, job ticket, dispatch, notified, range, site, cleared.
- Lead with the status: "Brief sent.", "Brief received.", "Listing live."
- No marketing fluff, no exclamation marks, no "Oops", "Awesome" or "Welcome aboard".
- Errors say what did not happen and what to do: "Your brief was not saved. Try again."
- Never promise what the system did not do. Pilot counts, references and "confirmation sent" come
  from the real result. Outside the launch markets we say we are checking the network by hand.

## The pieces

| Piece | Where | What it does |
| --- | --- | --- |
| Dispatch desk map | `DispatchConsole`, home hero | Outline of the visitor's country, the job site and the route a brief takes to the nearest covered cities. Follows the country picker and the site typed into the form. It is an illustration and its caption says how matching works. |
| Job ticket | `JobTicket`, inside the quote wizard | Tear-off stub that fills in service, site, timing and estimate as the visitor answers. Shows the job reference after sending. |
| Dispatch log | `DispatchResult`, after sending | A scope sweeps, log lines land one by one, one dot per pilot actually notified. |
| Service artwork | `ServiceArt` | Top-down drawings of each job as a drone sees it. Illustrations, not photographs. Swap for real photos when available. |
| Licence cards | `PilotDirectory` | Each pilot as an ID card: regulator, licence tier, insurance, range, gear, verified stamp, gold header for Pro. |
| Job reference | `briefReference()` | `DJ-` plus 8 characters of the brief id. Shown on the ticket, in the client email and in `/admin`. |

## Home page

The home page answers a client's questions in order: hero (question, answer, and the first two
answers of the brief), trust strip, services, how it works, prices, why licensed (pilots), the
decision, FAQ, final call to act. Copy lives in `src/config/home.ts` and comes from the owner's
brief; do not add reviews, numbers or proof. Claims that need evidence (`HOME_CLAIMS`: "UK wide",
"about 30 minutes") stay off until the data backs them up. Real aerial photos, one per section,
credited in `docs/photos.md`. The quote form asks Where, When, What, then Post. Pilot recruitment
stays out of the client path: "For pilots" sits in the footer. On phones a "Post your brief free"
bar shows whenever no other call to act is on screen.

## Every page

The personality is carried by shared pieces, so a new page gets it by using them.

| Piece | Where | What it does |
| --- | --- | --- |
| Desk status strip | `SiteHeader` (desktop), `MobileMenu`, `SiteFooter` | "Dispatch desk open", with the real country and city counts. |
| Section label | `.eyebrow` (`.eyebrow-amber` on pilot pages) | Monospace label with a short lead line above every section title. |
| Panel head | `.panel-head` | Readout strip across the top of a card saying what the card is. |
| Hero backdrop | `HeroBackdrop` | Chart grid and glow behind a first screen. Cyan for clients, amber for pilots. |
| Desk map on landing pages | `DispatchConsole` in `SeoLanding` | Every country, city and service page shows its own map, site and nearest cover. |
| Rate card | `SeoLanding` price table | Service artwork thumbnail, prices in readout type. |
| Licence preview | `LicencePreview` in `JoinForm` | The pilot's listing fills in as they type, the twin of the client's job ticket. Shown as "Issued" after sign-up. |
| Out of range | `not-found.tsx`, `error.tsx`, `pilots/loading.tsx` | Empty scope for 404, "Signal lost" for errors, "Pulling the pilot roster" while loading. |
| First-visit guide | `guide/SiteTour`, `guide/DeskStartHere` | A short tour (4 to 5 steps) that dims the page and points at one part at a time. It never starts by itself: a small "First time here?" card offers it once per browser (on phones only after the first scroll), and a "?" link restarts it. Tours on home (cyan), join and pilot desk (amber). The pilot desk opens with a "Start here" list built from the pilot's real account. Steps point at `data-guide` marks; a step whose target is hidden at that screen size is skipped. |
| Flight line | `SiteFooter` | Dashed line across the top of the footer with a drone at the end. |

Words: the pilot directory is the "pilot roster", the price guide is the "rate card", the
compliance list is the "pre-flight checklist", home is "the desk".

## Cursor drone

`CursorDrone` (in the root layout) tethers a small drone to the mouse pointer. It lags, swings and
settles like a balloon on a string. On every click its light blinks twice and a ring pulses out, to confirm the action. Desktop mouse pointers only (1024px and up), off under reduced
motion, never catches clicks, and stops animating once it has settled.

## Flight details

- `.readout` and `.readout-label`: monospace, uppercase, wide tracking, tabular numbers. Use for
  references, coordinates, distances and small labels. Not for body copy.
- `.chart-grid`: faint 40px chart grid that fades at the edges. Hero and console only.
- Motion is decoration: `.dj-ping`, `.dj-dash`, `.dj-rise`, `.dj-blink`, `.dj-sweep`. All of it
  switches off under `prefers-reduced-motion`, and the dispatch log then shows every line at once.
- Colours keep their meaning: cyan for the client's job, amber for pilots, emerald for done or
  verified.

## Map data

Outlines live in `public/maps/{iso}.json`, generated by `node scripts/build-maps.mjs` from Natural
Earth (public domain). Far-off territories are left out so the main landmass fills the frame.
