import type { ReactNode } from "react";

/*
 * Content for the private Day 1 build log. Plain facts from the repository,
 * the pull requests and the project notes. Never put passwords, API keys,
 * account ids, private email addresses or the cold-email domains here.
 */

export const STATS = [
  { label: "Build time", value: "~10 h" },
  { label: "Countries live", value: "8" },
  { label: "Pages for search", value: "~2,400" },
  { label: "Features shipped", value: "12 PRs" },
  { label: "Lines of code", value: "27k" },
  { label: "Database tables", value: "26" },
  { label: "Drone services", value: "20" },
  { label: "Cities and towns", value: "197" },
];

export const FEATS = [
  {
    title: "A live marketplace in 8 countries",
    text: "UK, Ireland, Germany, Canada, Australia, South Africa, the UAE and Nigeria, each with its own currency, regulator, licence rules and prices. Any other country can still send a job, which we match by hand.",
  },
  {
    title: "A 4-step quote form that feels like a dispatch desk",
    text: "Pick a service, describe the site, give the address (suggested as you type, or your current location) and send. A live map, a tear-off job ticket and a dispatch log show the job going out.",
  },
  {
    title: "\"Describe it\" for jobs not on the list",
    text: "A wedding, a lost dog, a roof in a field: Claude turns the client's own words into a clear brief, and it goes to every pilot in range instead of being forced into the nearest category.",
  },
  {
    title: "Automatic quotes that land in seconds",
    text: "Pilots set a standing price per service. When a matching job arrives, their quote is placed at once and shows on the client's screen before they leave the page.",
  },
  {
    title: "A credits business model",
    text: "Clients pay nothing. Pilots see every job free and spend credits only to quote. Packs in 8 currencies, Pro at £29 a month, refunds for fake leads, all on one tamper-proof ledger.",
  },
  {
    title: "Founders' deal with an honest countdown",
    text: "4 months of Pro for the price of 1, open for 7 days from the moment a pilot gets their first real job alert. The deadline is fixed per pilot and never resets.",
  },
  {
    title: "Job for credits",
    text: "A client pays us for a job; the pilot gets the job value back as credits plus 25%, which they spend quoting for more work. Admins can also offer a job free in exchange for credits.",
  },
  {
    title: "Job alerts on 3 channels",
    text: "Email, WhatsApp and browser push, each with a private job link. A soft \"want alerts?\" pop-up comes before the browser's own prompt, so fewer people say no.",
  },
  {
    title: "The Dispute Lab",
    text: "Either side raises a dispute and uploads evidence. Claude writes a rundown and a recommended verdict, a human admin approves it, strikes are applied, and decided cases go into an anonymous public gallery.",
  },
  {
    title: "About 2,400 pages for Google",
    text: "Every country, city, town and service, plus drone laws, price guides, pilot jobs pages, certification steps and 8 guides. Search Console and Bing are connected and the sitemap is submitted.",
  },
  {
    title: "A sales team that runs itself",
    text: "A daily finder pulls drone companies from official registers, pre-builds private profiles they can claim, and emails them through a separate, warmed-up sending setup. Jobs with no pilot trigger a rescue search.",
  },
  {
    title: "Job Radar and a worker handbook",
    text: "AI finds public posts where people ask for drone work and drafts a reply with a quote link. A human posts it. Staff log in with Owner, Management or Worker roles and learn the job from a built-in handbook.",
  },
];

export const TESTING_RULES = [
  "Never pay for anything. Payments are not switched on yet.",
  "Do not send a test job in the 8 launch countries, because it emails real pilots. Send test jobs in France (or another country outside the 8): those are matched by hand and email nobody.",
  "Start every name and business name with \"TEST\" so it can be cleaned up.",
  "Use a throwaway email inbox and the phone number +44 7700 900123 (a number reserved for drama and testing).",
  "Do not try to get into the admin area. If you need to test it, ask for a separate test login.",
  "Tell us what confused you, what broke, and what felt slow, with a screenshot and the page address.",
];

export const ARCHITECTURE: { name: string; tech: string; body: ReactNode }[] = [
  {
    name: "Pages people see",
    tech: "Next.js 14 · React · Tailwind",
    body: (
      <>
        <p>
          One Next.js app does everything. About 2,400 pages are built ahead of time as plain HTML, so they load fast
          and cost almost nothing to serve. The interactive parts (quote form, pilot sign-up, pilot settings, admin) are
          React components on top.
        </p>
        <p>
          Everything that differs by country lives in config files rather than in the database: currency, regulator,
          licence names, insurance rules, cities, towns, service prices and credit pack prices. Adding a country is
          mostly adding one block of config, and every page, form and price updates from it.
        </p>
      </>
    ),
  },
  {
    name: "Server logic",
    tech: "Next.js API routes on Vercel",
    body: (
      <>
        <p>
          About 45 small server routes handle sending a job, pilot sign-up, quoting, buying credits, disputes, alerts,
          the admin tools and incoming webhooks from Stripe and WhatsApp. There is no separate backend to run or pay
          for.
        </p>
        <p>
          Scheduled jobs run on Vercel Cron once a day: finding new drone companies (3 am), scanning for public job
          posts (7 am) and expiring old job credits with reminder emails (9 am). Other upkeep runs &ldquo;lazily&rdquo;
          when someone opens the page that needs it, which keeps the number of scheduled jobs low.
        </p>
      </>
    ),
  },
  {
    name: "Data",
    tech: "Supabase Postgres · Row Level Security · Storage",
    body: (
      <>
        <p>
          26 tables hold pilots, job briefs, bids, the credit ledger, disputes, staff, the Job Radar queue, prospects
          and sending domains. Every table is locked down with Row Level Security: the public can only add a job or a
          sign-up and read a public pilot directory view that has no contact details in it.
        </p>
        <p>
          Money moves through one database function that checks the balance, checks the 5-quotes-per-job cap, spends
          the credits and records the bid in a single locked step, so nobody can overspend or be charged twice.
          Dispute evidence goes into a private storage bucket, uploaded straight from the browser with one-time links.
        </p>
      </>
    ),
  },
  {
    name: "Outside services",
    tech: "Resend · Claude · Stripe · WhatsApp · Web Push · Instantly",
    body: (
      <ul>
        <li>
          <strong>Resend</strong> sends the site&rsquo;s own emails (job alerts, confirmations, dispute notices) from
          the main domain.
        </li>
        <li>
          <strong>Claude</strong> writes custom job briefs, drafts Job Radar replies, and writes dispute rundowns and
          recommended verdicts. If it is unavailable, every feature falls back to a template or a human.
        </li>
        <li>
          <strong>Stripe</strong> sells credit packs, Pro, the Founders&rsquo; deal and Job for credits. Called
          directly over its web API, no extra library.
        </li>
        <li>
          <strong>WhatsApp Cloud API</strong> and <strong>Web Push</strong> deliver job alerts. STOP replies are
          honoured automatically.
        </li>
        <li>
          <strong>Instantly</strong>, on separate domains and mailboxes, sends the cold &ldquo;claim your
          profile&rdquo; and job rescue emails, so the main domain&rsquo;s reputation is never at risk.
        </li>
        <li>
          <strong>Photon</strong> (OpenStreetMap) and <strong>postcodes.io</strong> suggest addresses as people type,
          for free.
        </li>
      </ul>
    ),
  },
  {
    name: "Growth and operations",
    tech: "Search engines · registers · admin desk",
    body: (
      <>
        <p>
          The sitemap, IndexNow pings, Search Console and Bing bring in search traffic. Official company registers (UK
          Companies House, the Australian CASA operator list and ABN Lookup, the Irish CRO) feed the pilot finder.
        </p>
        <p>
          A password-protected admin desk runs the business: dispatch board, pilots, credits, disputes, outreach, job
          rescue, Job Radar, sending domains, the staff handbook and the team page, each limited by role.
        </p>
      </>
    ),
  },
];

export const TRICKS = [
  {
    title: "A server key without the server key",
    text: "The database connector we had could not hand over Supabase's master key. Instead the server sends a long secret with each request, and the database itself checks a stored fingerprint (hash) of it before showing private rows. The site got full server access without that key ever existing in the code.",
  },
  {
    title: "Private links instead of accounts",
    text: "Pilots never make a password. Their settings page, each job, each dispute and each claimable profile has its own signed, unguessable link, and only a fingerprint of it is stored. If a link leaks, a new one is issued and the old one dies. It removes a whole sign-up step from the funnel.",
  },
  {
    title: "Charge the side that earns",
    text: "Clients post free, which keeps jobs flowing. Pilots see the whole job free, so they trust the leads, and pay credits only at the moment they quote. The client's contact details unlock with the quote, so there is nothing to gain by going around the site.",
  },
  {
    title: "Auto-bids only spend when they win a place",
    text: "A standing quote costs nothing until it is actually sent. If a pilot is short of credits, their auto-bid does not fail silently: they get a \"your auto-bid missed this job, top up\" alert. The missed job becomes the sales pitch.",
  },
  {
    title: "A countdown that is legal and still urgent",
    text: "Fake countdowns that reset are banned under UK consumer law. The Founders' deal timer starts at the pilot's first real job alert, the moment they can see the value, and the deadline is stored and never moves.",
  },
  {
    title: "Credits that expire to create the next job",
    text: "Credits earned from Job for credits or a free redo last 4 months; bought credits never expire. The oldest credits are spent first, and reminders go out 14 and 3 days before expiry. It nudges pilots to use them, which means more quotes and more jobs.",
  },
  {
    title: "Pay the pilot in credits, worth 25% more",
    text: "Job for credits lets a client pay us for the job while the pilot stays the service provider. The pilot gets the value as credits plus 25%. We keep the cash; they get more buying power; it all goes back into quoting.",
  },
  {
    title: "Never force a job into the wrong box",
    text: "A custom job only becomes a listed service if it plainly is one. Otherwise it goes to up to 40 pilots in range, whatever their specialty, because a thermal survey pilot can still film a wedding.",
  },
  {
    title: "AI recommends, a human decides",
    text: "The Dispute Lab's AI separates what the evidence proves from what is only claimed, but no verdict and no strike is final until a Management or Owner admin approves it. It is a platform decision, not a legal one, and the winner gets a printable case report for small claims court.",
  },
  {
    title: "SEO pages that are not spam",
    text: "Main cities get all 20 services; the 146 smaller towns get only the 5 core ones, so there are no thin doorway pages. Every page has its own prices in local currency, the local regulator's checklist, FAQs and real links to nearby places.",
  },
  {
    title: "Turn a dead end into a sales lead",
    text: "When a real job matches no pilot, one button searches our drafts, the official registers and the web near the job, drafts profiles for businesses found, and emails them the job with a link to claim both. An unfilled job recruits the pilot who fills it.",
  },
  {
    title: "Profiles that exist before the pilot signs up",
    text: "The finder pre-builds private draft profiles from public company data. The owner gets an email to claim it (pre-filled sign-up) or delete it in one click. Unclaimed drafts delete themselves after 30 days, and claimers get \"no commission for 5 years\" plus founder credits.",
  },
  {
    title: "Humans post, AI does the legwork",
    text: "Job Radar reads Reddit, Bluesky and Google Alerts, decides which posts are real requests, and drafts a personal reply with a tracked quote link to the right city and service. A worker posts it from their own account, then gets follow-up reminders to answer replies.",
  },
  {
    title: "Pages 3 times lighter with one drawing change",
    text: "A city page was 1.9 MB because one illustration drew 476 separate dots, up to 15 times per page. Redrawing them as a few grouped lines took the page to 0.67 MB with no visible change.",
  },
  {
    title: "A personality, not a form",
    text: "The whole site behaves like a calm dispatch desk: a live map of the visitor's country, a job ticket that fills in as they type, a dispatch log, pilots shown as licence ID cards, and a small drone on a string that follows the mouse. All motion switches off for people who ask for reduced motion.",
  },
  {
    title: "A trainee route for people without a licence",
    text: "Someone who ticks \"not certified yet\" on the sign-up form sees their own country's licence steps, official fees and the quickest legal route to paid work, instead of a dead end. Today's would-be pilot is next quarter's paying customer.",
  },
];

export const HURDLES = [
  {
    problem: "The Supabase approval prompt never appeared in the founder's app, so database changes could not be applied from the build session.",
    fix: "Every database change was written as a ready-to-paste SQL file (safe to run twice). The founder pasted each one into the Supabase SQL editor, and the build then checked that it had landed.",
  },
  {
    problem: "No access to Supabase's master (service role) key.",
    fix: "The hashed app-secret check described in Trick 01. The database decides who is the server, so no master key is needed.",
  },
  {
    problem: "Vercel preview links sit behind a Vercel login, and previews share the live database, so outside testers could not try changes before they went live.",
    fix: "Testing happens on the live site with strict rules: test jobs only outside the 8 launch countries (matched by hand, no pilot emails), everything prefixed \"TEST\", and ready-made SQL to delete test data afterwards.",
  },
  {
    problem: "The build machine could not reach the live site, Reddit, Bluesky, Brave Search, the Claude API, Instantly or several address services.",
    fix: "Features were tested end to end against local stand-ins for the database, Claude and email. Live pages were read through Vercel's own fetch tool. Calls that had to happen live ran from a Vercel sandbox, with a curl user agent because Cloudflare blocked the default one.",
  },
  {
    problem: "Cold email is regulated differently in every country.",
    fix: "A legal gate is built into the outreach tool: UK and Irish companies only (PECR); Canada and Australia only where the business published the address itself (CASL and the Spam Act), with the source page stored; Germany never emailed; South Africa, the UAE and Nigeria held. Every email has the sender's identity and a one-click unsubscribe, and a do-not-contact list is checked first.",
  },
  {
    problem: "Resend, our email provider, bans cold email in its terms.",
    fix: "Cold email runs through Instantly on separate domains and mailboxes that warm up for about 3 weeks before sending 20 to 30 a day each. The main domain only sends transactional email, so its reputation stays clean.",
  },
  {
    problem: "Sending domains can end up on spam blacklists without anyone noticing.",
    fix: "The admin desk checks each sending domain twice a day against Spamhaus, SURBL and URIBL plus its email records. Workers confirm, retire a listed domain with a checklist and must write down the cause, and the handbook forbids just buying new domains to hide the problem.",
  },
  {
    problem: "A request for bots that get round platform blocks to comment and DM automatically.",
    fix: "Declined: it leads to bans and breaks anti-spam law. Job Radar does the finding and drafting, and a real person posts from their own account. Faster to set up, and it lasts.",
  },
  {
    problem: "Google Places data cannot be stored or reused for outreach under its terms.",
    fix: "The pilot finder uses official open company registers (Companies House, CASA, ABN Lookup, the Irish CRO) and the businesses' own websites. No bought lists, no LinkedIn scraping, no guessed emails. Canada has no register that can be searched by name, so it uses web search only.",
  },
  {
    problem: "Taking payments for jobs without a registered company, and without holding client money.",
    fix: "A free UK sole-trader Stripe account. Job for credits is worded so we act as payment agent and the pilot remains the service provider. The site holds no money in disputes, and the terms say so.",
  },
  {
    problem: "Next.js cached private database reads, so pilots saw stale balances and case pages.",
    fix: "The server's database client always fetches fresh data (no-store).",
  },
  {
    problem: "Six features were built in parallel and all touched the same files (services, the admin desk, the database schema).",
    fix: "Each feature lived on its own branch and pull request, merged main back in before landing, and later features were adjusted to earlier ones (for example claimed profiles count as Founding Pilots, and money actions became owner-only once staff roles existed).",
  },
  {
    problem: "Hand-made fake urgency, \"forever\" offers and income promises can mislead.",
    fix: "\"No commission for 5 years\" instead of \"forever\", a fixed per-pilot deadline, and no guaranteed income claims in the start-a-drone-business guides.",
  },
];

export const TIMELINE = [
  { time: "13:15", text: "First version: marketplace, quote form, pilot sign-up, directory and 314 SEO pages for 8 countries." },
  { time: "14:52", text: "Phone layouts redesigned." },
  { time: "15:34", text: "Server can read private data without the master key." },
  { time: "16:49", text: "Jobs accepted from any country; one grouped country picker." },
  { time: "18:05", text: "Dispatch desk personality, cursor drone, address suggestions and current location." },
  { time: "19:30", text: "Renamed to Hire a Drone on its new domain. SEO round 1: 452 pages." },
  { time: "20:28", text: "SEO round 2: 15 more services, 146 towns, about 2,375 pages, share image, IndexNow." },
  { time: "20:46", text: "City pages cut from 1.9 MB to 0.67 MB." },
  { time: "20:49", text: "Dispute Lab, Terms and Conditions, Privacy Policy." },
  { time: "21:00", text: "Pre-built claimable profiles, claim emails and the automatic company finder." },
  { time: "21:20", text: "\"Something else? Describe it\" custom jobs." },
  { time: "21:33", text: "Staff roles, Job Radar and the worker handbook." },
  { time: "22:26", text: "Auto-bids, pilot credits, job alerts, Job for credits and the Founders' deal." },
  { time: "23:24", text: "Directory listings and sending-domain health checks for workers." },
  { time: "23:26", text: "Start-a-drone-business guides, certification steps for 8 countries, trainee sign-up." },
  { time: "23:27", text: "Job rescue for jobs no pilot covers." },
  { time: "23:32", text: "Irish and Australian company registers added to the finder." },
];

export const STILL_OFF = [
  { item: "Card payments (credits, Pro, Founders' deal, Job for credits)", state: "Built and tested; switches on when the Stripe account keys are added." },
  { item: "WhatsApp job alerts", state: "Built; switches on when the Meta WhatsApp Business setup is done." },
  { item: "Cold email campaigns", state: "Mailboxes warming up; first sends planned for around 19 December 2026." },
  { item: "Owner details on Terms and Privacy, ICO registration", state: "Pages are live; legal name, address and contact email still to add." },
  { item: "Australian business register search", state: "Built; needs a free ABN Lookup key." },
  { item: "Course affiliate links on certification pages", state: "Slot built and empty until training partners sign up." },
  { item: "More guides and German-language pages", state: "Planned as SEO round 3." },
];

export const SECTIONS: { id: string; title: string; body: ReactNode }[] = [
  {
    id: "idea",
    title: "The idea",
    body: (
      <>
        <p>
          Hiring a drone pilot is awkward. Clients do not know who is licensed or insured, what a fair price is, or
          whether the pilot will turn up. Pilots, meanwhile, struggle to find paying work and waste money on lead sites
          that sell the same job to everyone.
        </p>
        <p>
          Hire a Drone is a dispatch desk between the two. A client sends one brief and gets quotes from licensed,
          insured local pilots, often within minutes. Pilots get real jobs near them, see each job before paying
          anything, and only pay when they choose to quote.
        </p>
        <p>
          It is Day 1 of a 30-day challenge: a new business idea, built and launched, every day.
        </p>
      </>
    ),
  },
  {
    id: "money",
    title: "How it makes money",
    body: (
      <>
        <ul>
          <li>
            <strong>Credits to quote.</strong> 4, 6 or 10 credits per quote depending on the service (aerial photos are
            cheapest, mapping and LiDAR the most). Packs of 20, 50 and 120 credits, priced in each country&rsquo;s
            currency (£20, £45 and £100 in the UK).
          </li>
          <li>
            <strong>Pro membership.</strong> £29 a month (or local equivalent) with 30 credits a month, a gold licence
            card and priority.
          </li>
          <li>
            <strong>Founders&rsquo; deal.</strong> 4 months of Pro for one month&rsquo;s price, paid once.
          </li>
          <li>
            <strong>Job for credits.</strong> The client pays us for the job; the pilot is paid in credits worth 25%
            more, which flow straight back into quoting.
          </li>
          <li>
            <strong>Later:</strong> affiliate links for training courses on the certification pages, and the wider
            drone ecosystem (shop, parts, repairs, tutorials).
          </li>
        </ul>
        <p>
          New pilots get welcome credits (30 for the first 25 in each country, 10 after that). Claimed profiles get
          &ldquo;no commission on any job for 5 years&rdquo;. Fake leads are refunded from the admin desk.
        </p>
      </>
    ),
  },
  {
    id: "architecture",
    title: "Architecture in five layers",
    body: (
      <p>
        The whole business runs as one Next.js app on Vercel with a Supabase database, plus a handful of outside
        services that each switch on when their key is added. Nothing breaks if a service is missing: the forms say
        &ldquo;not switched on yet&rdquo; and the rest of the site keeps working.
      </p>
    ),
  },
  {
    id: "clients",
    title: "The client journey",
    body: (
      <>
        <ul>
          <li>
            <strong>Choose a country</strong> from one grouped picker. Outside the 8 launch countries the headline drops
            the 30-minute promise and says we will check the network by hand.
          </li>
          <li>
            <strong>Step 1, service.</strong> The 5 core services first, 15 more under a fold, or &ldquo;Something
            else? Describe it&rdquo;.
          </li>
          <li>
            <strong>Step 2, the job.</strong> Plain words. For custom jobs Claude writes an editable brief with a title;
            if it fails, the client&rsquo;s own words go out unchanged.
          </li>
          <li>
            <strong>Step 3, the site.</strong> Addresses suggested as you type, part-typed UK postcodes understood,
            &ldquo;Use my current location&rdquo;, and a check that the address is real before continuing.
          </li>
          <li>
            <strong>Step 4, send.</strong> The job is matched to pilots by distance and service, emailed and pushed to
            them, and any auto-bids land on the client&rsquo;s screen straight away.
          </li>
        </ul>
        <p>
          A job ticket fills in as the client answers and shows a reference like DJ-1A2B3C4D once sent, which also
          appears in emails and in disputes.
        </p>
      </>
    ),
  },
  {
    id: "pilots",
    title: "The pilot side",
    body: (
      <>
        <ul>
          <li>
            <strong>Two-minute sign-up</strong> with licence, certification and insurance fields that change per
            country, and a licence card that fills in as they type.
          </li>
          <li>
            <strong>Not certified yet?</strong> The form shows that country&rsquo;s licence steps, official fees and the
            fastest legal route to paid work. Each country page also tells pilots licensed abroad whether their licence counts there.
          </li>
          <li>
            <strong>Private settings link</strong> for auto-bids (a standing price per service), WhatsApp alerts and
            buying credits.
          </li>
          <li>
            <strong>Job links</strong>: every alert carries a signed link showing the full job. Quoting spends credits
            and unlocks the client&rsquo;s name, email and phone. At most 5 quotes per job.
          </li>
          <li>
            <strong>Free jobs for credits</strong>: when an admin offers a job free, every matched pilot is alerted and
            the first to take it gets the client&rsquo;s details; when it is done, they get credits.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "trust",
    title: "Trust and safety",
    body: (
      <>
        <h3>The Dispute Lab</h3>
        <ul>
          <li>Either side raises a dispute with the job reference and the email on the job; a private link is emailed.</li>
          <li>Up to 10 files of 50 MB each go into a private bucket. Claude reads photos and PDFs.</li>
          <li>The other side has 7 days to &ldquo;defend yourself&rdquo;, then the case is decided on the evidence.</li>
          <li>Claude writes a rundown and a recommended verdict; an admin edits and approves it before anything happens.</li>
          <li>3 active strikes in 12 months suspends a pilot (hidden, no jobs) or blocks a client from posting.</li>
          <li>One appeal within 14 days. Overturning removes the strike and lifts any suspension.</li>
          <li>
            Decided cases appear in a public gallery as anonymous, admin-reviewed summaries. Visitors can vote fair or
            unfair, but votes never change outcomes.
          </li>
        </ul>
        <h3>Legal pages</h3>
        <p>
          Terms and Conditions in 17 sections (we are an introducer, not a party to the job; pilot warranties on licence
          and insurance; credits; Pro; Job for credits; disputes; liability; English law) and a UK GDPR Privacy Policy
          with essential cookies only, so no cookie banner is needed.
        </p>
      </>
    ),
  },
  {
    id: "growth",
    title: "Growth engines",
    body: (
      <>
        <h3>Search (about 2,400 pages)</h3>
        <ul>
          <li>Country, city, town and service pages, each with local prices, the regulator&rsquo;s checklist, FAQs and structured data.</li>
          <li>Country-wide service pages, drone laws with &ldquo;how to get certified&rdquo;, price guides and pilot jobs pages.</li>
          <li>Service hubs and 8 guides, including &ldquo;Start a drone business with ₦3 million&rdquo;.</li>
          <li>Share images, an IndexNow &ldquo;ping search engines&rdquo; button, Google Search Console and Bing connected.</li>
        </ul>
        <h3>Pilot supply</h3>
        <ul>
          <li>Daily finder from official company registers, with pre-built private profiles to claim or delete.</li>
          <li>A 3-email claim campaign with a legal gate per country, from separate sending domains.</li>
          <li>Job rescue: up to 10 businesses near an unfilled job are invited to claim it, at most one email per business per week.</li>
          <li>Business directory listings, run as a worker task from a ready-made listing pack.</li>
        </ul>
        <h3>Client demand</h3>
        <ul>
          <li>Job Radar finds public requests and drafts honest replies with tracked quote links.</li>
          <li>A video script pack (8 shorts and a long tutorial) for the start-a-drone-business campaign.</li>
        </ul>
      </>
    ),
  },
  {
    id: "operations",
    title: "Running the business",
    body: (
      <>
        <ul>
          <li>
            <strong>Three staff roles.</strong> Owner (everything, including money and staff), Management (jobs,
            pilots, refunds, disputes, assigning work) and Worker (Job Radar, the handbook and domain checks only).
            Each person has their own login; pausing someone signs them out at once.
          </li>
          <li>
            <strong>Worker handbook.</strong> The jobs only a human can do, the rules (honesty, no unsolicited DMs,
            about 20 replies a day, no price promises) and step-by-step guides with screenshots, editable by managers.
          </li>
          <li>
            <strong>Dispatch board.</strong> Every job with its matched pilots, quotes, credits spent, a fake-lead
            refund button and one-tap WhatsApp brokering.
          </li>
          <li>
            <strong>Automation.</strong> Daily jobs for the finder, the radar and credit expiry; disputes, domain checks
            and radar scans also run when their pages are opened.
          </li>
        </ul>
      </>
    ),
  },
  { id: "tricks", title: "The tricks", body: <p>The ideas that make it work better, cheaper or more honestly than the obvious way.</p> },
  { id: "hurdles", title: "Hurdles we got round", body: <p>What got in the way during the day, and what we did instead.</p> },
  {
    id: "timeline",
    title: "The day, hour by hour",
    body: <p>Times are when each piece went live on the main site (UK time, 28 November 2026).</p>,
  },
  {
    id: "still-off",
    title: "Still to switch on",
    body: <p>Everything below is already built. Most of it waits only on an account or a key.</p>,
  },
];
