# New project playbook

How to start a new project (CESPRO, the KB portal, or any other) with everything Hire a Drone
learnt about security, payments and growth already built in. Written for the owner, not a developer.
Claude does the code; you do the accounts and keys, in this order.

Time needed: about 90 minutes of your time, spread over a day (domain and email checks take a few hours to go green).

---

## Step 0. Tell Claude to start the project (2 minutes)

In the project's thread, say: **"Start <project name> from the starter kit."**
Claude makes a new private GitHub repository from the `starter-kit` folder, changes the name, prices
and wording in `src/config/kit.ts`, and opens it for you. Everything below plugs into that repository.

---

## Step 1. Accounts (once for all projects)

You already have all of these from Hire a Drone. Use the same logins; each project just gets its own
"project" inside each one.

| Service | What it does | Link |
|---|---|---|
| GitHub | Stores the code | https://github.com |
| Vercel | Runs the website | https://vercel.com/dashboard |
| Neon | The database | https://console.neon.tech |
| Resend | Sends the site's emails | https://resend.com |
| Stripe | Card payments | https://dashboard.stripe.com |

---

## Step 2. Database (Neon), 15 minutes

1. Open https://console.neon.tech and press **New Project**. Name it after the project, pick the
   region closest to your customers (**AWS Europe (London)** for the UK), and press **Create**.
   One Neon project per website; never share a database between two projects.
2. Open **SQL Editor** (left menu). It runs as the project owner, which is what setup needs.
3. Paste each file from the `sql` folder, **in this order**, pressing **Run** after each:
   1. `01-foundation.sql`
   2. `02-accounts-and-credits.sql`
   3. `03-admin-team.sql`
   4. `04-app-role.sql`: first replace `PASTE-A-NEW-PASSWORD` with a 48-character random password
      (ask Claude for one, or https://www.random.org/strings/ with letters and digits). It should
      finish with one row: `app_user | true | false`. **Keep that password for the next step.**
   5. `90-security-check.sql`: every line must say `ok`. If one does not, send Claude a screenshot.
4. Make the website's connection string:
   - On the project's dashboard press **Connect**, keep **Connection pooling** on, and copy the
     string. It starts `postgresql://neondb_owner:` followed by the owner password.
   - In a text editor, replace `neondb_owner:` and the password after it (up to the `@`) with
     `app_user:` and the password from 04. Example:
     `postgresql://app_user:YOUR48CHARPASSWORD@ep-cool-name-123456-pooler.eu-west-2.aws.neon.tech/neondb?sslmode=require`
   - That is your `DATABASE_URL` for Step 4. **Never put the `neondb_owner` string in Vercel**: it can
     delete everything. The `app_user` one cannot.
   - Delete the text file afterwards.
5. Leave Neon's **Data API** switched off (it is off unless you turn it on). The website talks to
   the database only from its own server.

Do not create the website's login under **Roles** in the Neon Console: roles made there get owner
powers. Always use `04-app-role.sql`.

---

## Step 3. Website (Vercel), 10 minutes

1. Open https://vercel.com/new and **Import** the new GitHub repository Claude made.
2. Before pressing Deploy, open **Environment Variables** and add the ones from Step 4.
   (You can also add them later in **Settings → Environment Variables**, then **Redeploy**.)
3. Press **Deploy**. The site goes live on a free `something.vercel.app` address.
4. Turn on visitor counting: open the project, go to the **Analytics** tab and press **Enable**.

---

## Step 4. Keys (environment variables)

Add each one in Vercel → your project → **Settings → Environment Variables**. The full list with
notes is in `.env.example`. For the random ones, ask Claude for three different 48-character secrets.

| Name | Where it comes from |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Your domain, e.g. `https://cespro.co.uk` (the vercel.app address until you have one) |
| `LEGAL_FOOTER` | Your legal name and postal address, shown in every marketing email (the law requires it) |
| `DATABASE_URL` | The `app_user` connection string you made in Step 2.4 |
| `ADMIN_PASSWORD` | A long password only you know. Signs you in at `/admin` as the owner |
| `LINK_SECRET` | Random 48 characters (customer links and unsubscribe links) |
| `CRON_SECRET` | Random 48 characters (Vercel uses it for the daily jobs by itself) |
| `RESEND_API_KEY` | Step 5 |
| `RESEND_FROM_EMAIL` | Step 5, e.g. `CESPRO <dispatch@cespro.co.uk>` |
| `STRIPE_SECRET_KEY` | Step 6 |
| `STRIPE_WEBHOOK_SECRET` | Step 6 |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | Step 7 |
| `INDEXNOW_KEY` | Random 32 letters and numbers |

After adding keys: **Deployments → the top one → ⋯ → Redeploy**. Then open `yoursite/admin`, sign in
with only the password (leave email empty), and the **Setup checklist** shows a ✅ for each key in place.

---

## Step 5. Domain and email, 20 minutes (+ a few hours waiting)

1. **Buy the domain in Vercel** (it then sets up its own records):
   project → **Settings → Domains** → type the name → **Buy**. Then **Add** it to the project.
   Put the domain into `NEXT_PUBLIC_SITE_URL`, and the old vercel.app address into `OLD_HOST`, so
   Google only ever sees one address. Redeploy.
2. **Resend**: open https://resend.com/domains → **Add Domain** → type the domain. Resend shows a
   a few DNS records. Copy each one into Vercel → **Domains → your domain → DNS Records → Add**
   (or send Claude a screenshot and Claude adds them). Wait until Resend shows **Verified**.
3. Open https://resend.com/api-keys → **Create API Key** (Sending access) → copy it into
   `RESEND_API_KEY`. Set `RESEND_FROM_EMAIL` to an address on the domain.
4. Replies: on Hire a Drone, replies to `dispatch@` land in a free Resend inbox. Do the same here, or
   forward to your normal inbox.

**Never send cold (marketing to strangers) email through Resend.** Its rules forbid it and it would
put the site's own emails (receipts, password links) into spam. Cold email uses a separate domain
and tool: see `docs/GROWTH-ENGINE.md`.

---

## Step 6. Card payments (Stripe), 20 minutes

Use **test mode** first (the toggle at the top of the Stripe dashboard).

1. https://dashboard.stripe.com/test/apikeys → copy the **Secret key** (`sk_test_...`) into `STRIPE_SECRET_KEY`.
2. https://dashboard.stripe.com/test/webhooks → **Add destination / Add endpoint**:
   - URL: `https://yourdomain/api/stripe/webhook`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
     `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Save, then reveal the **Signing secret** (`whsec_...`) and put it in `STRIPE_WEBHOOK_SECRET`.
3. Redeploy, then ask Claude to run the payment test (test card `4242 4242 4242 4242`, any future date, any CVC).
4. Only after the test passes: switch Stripe to **live**, repeat 1 and 2 with the live keys
   (`sk_live_...` and a new live webhook), redeploy. The admin page then says **LIVE mode**.
   The site refuses test payments on the live site and live payments on a test site by itself.

---

## Step 7. Search engines, 10 minutes

1. **Google**: https://search.google.com/search-console → **Add property → Domain** → it gives a TXT
   record → add it in Vercel → **Domains → DNS Records** → **Verify**. Then **Sitemaps** → enter the
   full address `https://yourdomain/sitemap.xml` → **Submit**.
2. **Bing**: https://www.bing.com/webmasters → **Import from Google Search Console** (one click, it
   copies the site and sitemap).
3. After each big release, press **Ping search engines** on `/admin`. That tells Bing and the other
   IndexNow engines about new pages within hours.

---

## Step 8. Before launch: test with outside AIs (Claude runs this)

1. Code review by ChatGPT or Gemini, then a live-site test by Manus. Protocols and paste-in prompts
   are in `docs/OUTSIDE-TESTING.md`.
2. Every run is written up in `docs/qa/` and every release in `docs/TRACK-RECORD.md`, and a copy is
   saved to the project files `track-record` folder.
3. Re-run `sql/90-security-check.sql` after every new table.

---

## Step 9. Growth (from launch day)

Follow `docs/GROWTH-ENGINE.md`: scoreboard first, then SEO pages, directory listings, the social
Job Radar, cold email to businesses, and the first-visit guide. Claude builds each one for the
project; your part is the accounts each one needs (listed there).

---

## Costs (checked 4 December 2026 on each service's pricing page)

| Service | Free tier covers | Paid when |
|---|---|---|
| Vercel Hobby | Personal projects | Commercial use: Vercel's terms ask for Pro ($20/month) once the site makes money |
| Neon Free | 100 projects; 1 GB storage and 100 compute hours a month per project (20 GB storage across all); sleeps after 5 minutes idle and wakes on the next visit (a second or so) | Launch plan, pay as you go, no monthly minimum: about $15/month for a small busy site |
| Resend Free | 3,000 emails a month, 100 a day, 3 domains | Pro $20/month: 50,000 emails, no daily limit, 10 domains |
| Stripe | No monthly fee | 1.5% + 20p per UK card payment |

Neon's free plan is enough to start every project on: 100 projects means no need to pay per new project. A project only needs the paid Launch plan when it uses up its 100 compute hours in a month (the database would then pause until the next month) or passes 1 GB. Claude re-checks these prices whenever you start a project.
