# Growth engine (reusable from Hire a Drone)

What Hire a Drone built to get found and get customers, written so any project can repeat it.
Order matters: measure first, then the free channels, then paid ones only after the first sale.

| # | Piece | What it does | Built in the kit? | Your part |
|---|---|---|---|---|
| 1 | Scoreboard | Visitors, sign-ups, paying customers, revenue per channel | Visitor counting yes (Vercel Analytics); the scoreboard page is built per project | Press **Enable** on Vercel's Analytics tab |
| 2 | SEO basics | Sitemap, robots, share previews, Google/Bing verification, IndexNow | Yes | Search Console + Bing (PLAYBOOK step 7) |
| 3 | SEO pages | Useful pages for each service × place, guides, prices, rules | Pattern only (see below) | Nothing |
| 4 | Directory listings | 100-site Launchpad tracker + copy-paste business profile | Process (below) | Your own logins for Google, Bing, Apple, socials |
| 5 | First-visit guide | A short tour so first-time visitors know what to do | Built per project | Nothing |
| 6 | Job Radar (social listening) | Finds public posts asking for what you sell, drafts a reply, a human posts it | Process + rules (below) | Reddit/Bluesky accounts |
| 7 | Cold email to businesses | Finds businesses from public registers, emails them legally | Process + rules (below) | Separate domain + Instantly account |
| 8 | Referral / earn credits | Customers earn credits by doing work or inviting others | Ledger supports `earned` credits | Decide the reward |
| 9 | Ads | Google Ads to people already searching | Not until the first sale | Card + budget cap |

## 1. Scoreboard first

Hire a Drone's lesson: without numbers per channel nobody can tell what works. Before any
marketing, each project gets an owner-only scoreboard: visitors (Vercel Analytics), sign-ups,
paying customers and revenue, split by where each one came from (save the `?ref=` or UTM on
sign-up). Judge each channel after 2 weeks against a target written down in advance.

## 2–3. SEO

- Kit already has: `sitemap.ts` (no fake dates), `robots.ts`, metadata and share cards in
  `layout.tsx`, verification codes from env vars, IndexNow key and the **Ping search engines** button,
  and a redirect from the old vercel.app address to the real domain (`OLD_HOST`).
- Page pattern that worked: one hub per service, one page per service × country, guides, a prices
  page and a rules/regulations page per country. Each page needs real, different content
  (prices, local rules, FAQs) of about 1,000+ words.
- **Warning from the December research:** thousands of near-identical town pages on a new domain
  risk Google's "scaled content" and "doorway pages" rules. Start with the pages that have real
  unique content and add more as Google indexes them.
- New domains index slowly: 2 to 3 weeks of "Discovered, not indexed" is normal. Directory links help.

## 4. Directory listings (Launchpad)

- Make one business profile file (name, one-line and long description, categories, logo, website,
  `dispatch@` email, service area, no home address shown).
- Track 100 directories in a Launchpad tracker (status per site). Order: Google Business Profile
  (service-area business, hide the address) → Bing Places "Import from Google" → Apple Business →
  the rest.
- Rules: no bots, no CAPTCHA bypass, no fake accounts. Sites that need your own login (Google, Bing,
  Apple, LinkedIn, Facebook, Instagram, YouTube) are done by you; the rest can be handed to Manus or
  a worker with a paste-in brief. Paid shortcut after the first sales: BrightLocal Citation Builder
  (about $2–3 per site).

## 6. Job Radar (social listening)

- A daily job searches public posts (Reddit, Bluesky) for people asking for what the project sells,
  scores them, and drafts a helpful reply. A **human** reviews and posts it from a real account.
- Rules: never auto-post, no bots, no fake accounts, no evading platform limits, follow each
  community's self-promotion rules, reply only where the post genuinely asks.
- Keys: AI key for the reply writer; Reddit and Bluesky public search.

## 7. Cold email to businesses

- **Never through Resend or the main domain.** Use a separate look-alike domain (for example
  `getcespro.com`) with its own mailboxes, warmed up, sent by Instantly (or similar).
- Find businesses only from public registers and the business's own website (not Google Maps data).
- Legal rules by country (built into Hire a Drone's eligibility check):
  UK and Ireland: limited companies only, not sole traders. Canada and Australia: only addresses the
  business published itself, keep the source page. Germany, South Africa: do not cold email.
- Every email: real name, legal footer with postal address, honest subject, why you are writing,
  one-click unsubscribe, honoured everywhere (suppression list synced to the sending tool).
- Watch sending-domain health weekly (blacklists, SPF/DKIM/DMARC); retire a listed domain.

## 8. Earn credits

The credit ledger already allows `earned` credits (for doing work, referrals, reviews) and
`expires_at` for free credits, so "earn instead of buy" offers need no database change.

## 9. Ads

Only after the first paid sale proves people pay. Google Ads to people searching for the service,
with a hard monthly cap and an automatic stop if a week brings no sign-ups. Social posting and Meta
ads were the weakest channels in the December research for business buyers.
