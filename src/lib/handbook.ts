/**
 * The worker handbook: the jobs workers do, the rules they follow, and
 * step-by-step guides with screenshots. Stored in public.handbook_entries and
 * edited by Lord and Management admins at /admin/handbook. When the table is
 * empty, the starter entries below are added.
 *
 * Every job here is one only a person can do: reading a post and judging it,
 * writing in their own voice from their own account, and talking to people.
 * Nothing here is automated posting, fake accounts or unasked-for messages.
 */

export type HandbookKind = "task" | "rule" | "guide";

export interface HandbookEntry {
  id: string;
  kind: HandbookKind;
  title: string;
  how_often: string | null;
  summary: string | null;
  body: string;
  sort_order: number;
  updated_at: string;
  updated_by: string | null;
}

export type StarterEntry = Pick<HandbookEntry, "kind" | "title" | "how_often" | "summary" | "body" | "sort_order"> & {
  /** Earlier titles of this entry, so an untouched copy in the database can be updated. */
  aliases?: string[];
};

/** Who the starter entries are saved as. A row still saved by this name has not been edited by a person. */
export const STARTER_AUTHOR = "Starter handbook";

export const KIND_LABELS: Record<HandbookKind, { plural: string; single: string; intro: string }> = {
  task: {
    plural: "Your jobs",
    single: "Job",
    intro: "The work we pay for. Each job says how often to do it and links to the guide that shows how.",
  },
  rule: {
    plural: "Rules",
    single: "Rule",
    intro: "Follow these every time. Breaking them can get our accounts banned, so they matter more than speed.",
  },
  guide: {
    plural: "How-to guides",
    single: "Guide",
    intro: "Step by step, with pictures. Start with the first one on your first day.",
  },
};

/** Jobs whose title starts with this are for Lord and Management only. Workers never see them. */
export const MANAGER_PREFIX = "Manager: ";

export function isManagerEntry(entry: Pick<HandbookEntry, "kind" | "title">): boolean {
  return entry.kind === "task" && entry.title.startsWith(MANAGER_PREFIX);
}

export const STARTER_ENTRIES: StarterEntry[] = [
  // ---------------------------------------------------------------------------
  // Jobs
  // ---------------------------------------------------------------------------
  {
    kind: "task",
    sort_order: 10,
    title: "Reply to people asking for a drone pilot",
    how_often: "Every working day, until the To reply list is empty",
    summary: "The main job. The Job Radar finds the posts and drafts a reply. You read, edit, post and mark done.",
    body: `Open **Job Radar**. Every card is a public post where someone may need drone work.

1. Read the whole post. Is the person really looking for someone to fly a drone for them? If not, press **Not a job**.
2. Edit the draft so it answers what they actually asked and sounds like you. Never paste it unchanged.
3. Press **Copy reply & open post**, paste it as a comment from your own account, and post it.
4. Copy the link to your comment, come back, paste it in the box under the buttons and press **Save as done**.

See the guide **How to reply to a post** for pictures.`,
  },
  {
    kind: "task",
    sort_order: 20,
    title: "Answer replies to our comments (follow-ups)",
    how_often: "Every working day, before new replies",
    summary: "People answer our comments. A fast, friendly answer is what turns a comment into a job.",
    body: `Open **Job Radar** and go to the **Follow-ups** tab. It lists comments you posted that are due a check.

1. Press **Open my comment** and read any new replies under it.
2. If someone asked a question, answer it in the thread. Use the FAQ guide for facts.
3. If they asked you to message them, you may now send a private message. Keep it short and include the quote link.
4. Come back and press **Answered a reply** or **Checked, no new replies**.

Each comment comes back for checking a few times over about a week, then drops off the list.`,
  },
  {
    kind: "task",
    sort_order: 30,
    title: "Reply to comments and messages on our own pages",
    how_often: "Twice a day (morning and late afternoon UK time)",
    summary: "Answer every comment and message on Hire a Drone's own Facebook, Instagram, TikTok, YouTube and Google profile.",
    body: `When we give you access to our pages, check each one for new comments, messages and reviews.

- **Questions about hiring a pilot:** answer, then point them to the free quote form: https://hireadrone.co/#quote
- **Pilots asking how to join:** send them to https://hireadrone.co/pilots
- **Google reviews:** thank good reviews by name. For a bad review, say sorry, say we will look into it, and tell a manager the same day. Never argue.
- **Spam or abuse:** hide or delete it, do not answer.
- **Anything about money, refunds or a complaint:** do not promise anything. Tell the customer a manager will reply within one working day, then tell a manager.

Write the number of comments and messages you answered in your daily report.`,
  },
  {
    kind: "task",
    sort_order: 40,
    title: "Find job posts the radar cannot see",
    how_often: "30 minutes a day",
    summary: "Facebook groups, Nextdoor and WhatsApp groups are private to software. You can read them, so you add the posts by hand.",
    body: `Our software can only read public sites. Many people ask for drone pilots in places it cannot reach:

- Facebook groups (local community groups, estate agents, roofers, wedding planners, farmers, events)
- Nextdoor
- WhatsApp and Telegram community groups you are a member of
- Local forums and Gumtree "services wanted" posts

When you see someone asking for drone photos, video, a survey or an inspection:

1. Copy the post text.
2. On the Job Radar page, paste it in the **Found a job post yourself?** box, add the link if there is one, and press **Draft a reply**.
3. The radar writes a reply for it. Reply as usual.

Search words to use in groups: drone, aerial photos, roof survey, need a drone pilot, drone video, aerial footage, drone inspection.`,
  },
  {
    kind: "task",
    sort_order: 50,
    title: "Join groups and stay active in them",
    how_often: "Join 2 new groups a week, help in your groups every day",
    summary: "Groups only welcome people who help. Be a useful member first so our replies are trusted.",
    body: `Join local community, property, construction, farming, wedding and event groups in the countries we serve (UK, Ireland, Canada, Australia, Germany, South Africa, the UAE and Nigeria).

- Read the group rules before posting anything. Some groups ban business links: in those, answer the question and say "message me if you want the link".
- Answer drone questions even when there is no job in it (rules, costs, what a survey shows). Our price and rules pages help: https://hireadrone.co/guides
- Keep a list of the groups you joined, with the date, in your daily report.
- If a group admin asks you to stop posting links, stop in that group and tell a manager.`,
  },
  {
    kind: "task",
    sort_order: 60,
    title: "List Hire a Drone on business directories",
    aliases: ["List Hire a Drone on directories"],
    how_often: "About 1 hour in total (5 minutes a site), then whenever a manager adds sites",
    summary: "Add our business to 14 directory and profile sites. Each one needs a person to fill in forms and confirm emails.",
    body: `Each listing is a link from a trusted site to hireadrone.co, which helps us show up higher on Google. Work down the list in order: the first ones matter most.

## Before you start

- Use only the **listings email** your manager gives you to sign up and to confirm. Never use your personal email.
- Copy the details below **exactly**. The name, website and description must be the same on every site, so search engines trust them.
- When a form asks for a street address, choose **service area** or **online only**. We have no shop. Never type a made-up address.
- Never pay for anything. If a site asks for money or a card, stop and tell a manager.

## Copy-paste details

- **Business name:** Hire a Drone
- **Website:** https://hireadrone.co
- **Contact email:** the listings email from your manager
- **Categories:** Drone services, Aerial photography, Surveying, Building inspection, Online marketplace
- **Logo:** ask your manager for the logo file
- **Business type:** online service, service area, no street address

**Short description** (under 160 characters):

> Get 3 free quotes from licensed, insured local drone pilots for roof inspections, surveys, filming and more in 8 countries.

**Long description:**

> Hire a Drone connects homeowners, businesses and builders with licensed, insured drone pilots near them. Describe your job once and get up to 3 quotes from local pilots, free and with no obligation. We cover 20 drone services, including roof and building inspections, land and topographic surveys, solar panel inspections, property photography, construction progress filming, wedding and event filming, and agricultural surveys. Pilots give their licence details and confirm their insurance when they join, and Pro Verified pilots have their documents checked by hand. We operate in the UK, Ireland, Canada, Australia, Germany, South Africa, the UAE and Nigeria.

## The sites, in order

1. **Bing Places** (https://www.bingplaces.com): add the business as a service-area business. Ask your manager which Microsoft account to use.
2. **Google Business Profile** (https://business.google.com): service-area business, no address shown. Skip it if Google insists on a shop address, and tell your manager.
3. **LinkedIn company page** (https://www.linkedin.com/company/setup/new/): name, website, logo and the long description.
4. **Facebook page** (https://www.facebook.com/pages/create): category "Drone service", the website link and the short description.
5. **Instagram and X profiles**: put https://hireadrone.co in the bio of each.
6. **Trustpilot** (https://business.trustpilot.com): claim the free business page.
7. **Crunchbase** (https://www.crunchbase.com/add-new): add the company as a startup with the website and short description.
8. **Product Hunt** (https://www.producthunt.com): create the product page only. Do not press launch.
9. **Yell.com** (https://www.yell.com/free-listing/): free UK listing, category "Aerial photography".
10. **FreeIndex** (https://www.freeindex.co.uk): free UK listing, category "Drone services".
11. **Cylex UK** (https://www.cylex-uk.co.uk): free UK listing.
12. **Apple Business Connect** (https://businessconnect.apple.com): puts the business on Apple Maps.
13. **Hotfrog** (https://www.hotfrog.co.uk): free listing.
14. **BetaList** (https://betalist.com/submit): free listing for new startups.

## When each one is done

1. Open the confirmation email in the listings inbox and press the link.
2. Copy the link to the live listing.
3. Put the site name and the listing link in your daily report. Write "waiting for approval" if the site checks listings first.

Some sites send a postcard or phone call to check the business. If that happens, stop and tell your manager.`,
  },
  {
    kind: "task",
    sort_order: 65,
    title: "Check the sending domains and retire blacklisted ones",
    how_often: "Every working day, first thing",
    summary: "Keep our cold-email domains healthy. Test any domain marked Check this, and retire one that is really blacklisted.",
    body: `Open **Sending domains** in the admin menu. Every domain we send cold email from is checked against public blacklists twice a day.

1. Look for domains marked **Check this** or **Blacklisted**. If all say **Healthy**, you are done.
2. For a **Check this** domain, press the **MXToolbox blacklist check** and **Spamhaus lookup** buttons and read the results.
3. If neither test lists the domain, press **Tested: it is fine**.
4. If a test lists it, copy the result page link, paste it in the box and press **Mark as blacklisted**.
5. Retire a blacklisted domain the same day. See the guide **How to retire a blacklisted domain**.

Write any domain you marked or retired in your daily report.`,
  },
  {
    kind: "task",
    sort_order: 70,
    title: "Clean the radar list",
    how_often: "While you work through the list",
    summary: "Mark posts that are not real jobs, so the list stays short and the radar learns what we want.",
    body: `Press **Not a job** for posts like these:

- Someone selling a drone, or asking which drone to buy
- A pilot looking for work (they are not a customer)
- News stories, adverts, or posts older than two weeks
- Jokes, spam, or anything about weapons or spying on people
- Posts from countries we do not serve

If you are not sure, leave it for a manager and add a note in your daily report.`,
  },
  {
    kind: "task",
    sort_order: 75,
    title: "Post our videos and posts on our own pages",
    how_often: "3 times a week",
    summary: "Keep our pages alive with the drone-business videos and tips your manager gives you.",
    body: `Your manager shares the videos and post texts (the "start a drone business" shorts, guides and tips).

1. Post one item on each of our pages: Facebook, Instagram, TikTok and YouTube Shorts.
2. Use the caption your manager gave you. Add the link https://hireadrone.co/guides where the platform allows links.
3. Never promise that people will earn a set amount of money. Say what the work is, not what it pays.
4. Answer comments on the post as part of your normal comment replies.

Write what you posted, and where, in your daily report.`,
  },
  {
    kind: "task",
    sort_order: 76,
    title: "Weekly site check",
    how_often: "Once a week (Monday morning)",
    summary: "Use the site like a customer and a pilot would, and report anything broken before real people find it.",
    body: `Use your phone, not a computer, because most visitors use phones.

1. Open https://hireadrone.co and check the page loads and the map shows.
2. Press **Get free quotes** and go through the form up to the last step. **Do not press send.** Real pilots get an email for every job sent.
3. Open https://hireadrone.co/pilots and check the sign-up form opens. Do not sign up.
4. Open one city page (for example search "drone survey Manchester hire a drone" on Google) and check it loads.
5. Open https://hireadrone.co/guides and one guide.

If anything is slow, broken, shows an error or looks wrong, take a screenshot and send it to your manager the same day. Write "Site check: all fine" or what you found in your daily report.`,
  },
  {
    kind: "task",
    sort_order: 80,
    title: "Send your daily report",
    how_often: "At the end of every working day",
    summary: "A short report on the Ask the manager page. The Manager AI checks it straight away.",
    body: `Open **Ask the manager** in the admin menu and scroll to **Daily report**.

1. Your Job Radar numbers are filled in for you. Check them.
2. Fill in the rest: comments and messages answered on our pages, posts you added by hand, groups joined (names), directory listings done (links), videos or posts put on our pages, the site check on Mondays, and any problems or questions.
3. Press **Send report**. The Manager AI compares it with what Job Radar counted and tells you if something looks off. Fix it and send again if needed (sending again replaces the report).

Forgot yesterday? Choose **Yesterday (sending late)** at the top.

Your manager sees every report and the Manager AI's notes.`,
  },

  // ---------------------------------------------------------------------------
  // Manager jobs. Titles start with MANAGER_PREFIX; workers never see them.
  // ---------------------------------------------------------------------------
  {
    kind: "task",
    sort_order: 195,
    title: "Manager: read the AI agents page",
    how_often: "Every day, first thing",
    summary: "The Manager AI checks the Worker AI and the team every morning and lists what needs a person.",
    body: `Open **AI agents** in the admin menu.

1. Read **Today's briefing**.
2. Work through **Needs a person**, most urgent first. Press **Resolved** when you have dealt with one. Problems the AI can see are fixed close by themselves.
3. Open the workers' daily reports marked **Check** or **Problem** and talk to the worker.
4. If an agent did not run, press **Run now**. If it still fails, tell the Owner.

The agents never spend money, give credits, delete anything or punish anyone. Those decisions stay with people.`,
  },
  {
    kind: "task",
    sort_order: 200,
    title: "Manager: check new job briefs and hand-match",
    how_often: "Every day",
    summary: "Make sure every job reached pilots. Jobs from outside our 8 countries need a person to match them.",
    body: `Open the admin home page and read **Incoming job briefs**.

1. Briefs marked **Outside our countries: hand-match** get no pilot emails. Find a pilot (directory, job rescue or web search) and send them the job.
2. Briefs with **0 matched** pilots: open **Find pilots for this job** (job rescue). It drafts nearby businesses and emails them a claim link that carries this job.
3. A job with no quote after 24 hours: run job rescue for it too.
4. Briefs that look fake or abusive: leave them unmatched and note them.`,
  },
  {
    kind: "task",
    sort_order: 210,
    title: "Manager: check new pilots' licence and insurance",
    how_often: "Every day",
    summary: "Pilots go live as soon as they sign up, but we promise clients that pilots are checked. This is that check.",
    body: `In **Registered pilots** on the admin home page, look at every pilot who joined since yesterday.

1. Check the licence or operator number they gave looks real for their country (the country's drone rules page says what it should be).
2. Check they named an insurer. Ask for the certificate by email if anything looks wrong.
3. If it is fake or missing, press **Hide this pilot** under their business name and email them what is needed. Press **Show this pilot again** once they send it. A hidden pilot gets no jobs and is not in the directory.

Never share a pilot's contact details outside the site.`,
  },
  {
    kind: "task",
    sort_order: 220,
    title: "Manager: refunds and disputes",
    how_often: "Every day when there are open cases",
    summary: "Refund credits for fake leads, and approve or change the AI's dispute verdicts.",
    body: `- **Fake lead refunds:** when a pilot reports a fake job, check the brief. If it is fake, press **Fake lead: refund credits** on that brief.
- **Disputes:** open **Disputes**. Read the AI's summary and the evidence yourself, then approve or change the verdict. Strikes only apply once you approve.
- **Appeals:** decide each appeal within 7 days. Someone other than the first decider should look at it if possible.
- **Gallery:** approve the anonymised summary before a case goes public. Decide takedown requests: keep or remove, with a reason.
- Gifting credits and Job for credits are for the Owner only. Pass those cases to the Owner.`,
  },
  {
    kind: "task",
    sort_order: 230,
    title: "Manager: answer customers and check the worker",
    how_often: "Every day",
    summary: "Answer client and pilot messages within one working day, and check the worker's daily report.",
    body: `1. Answer emails and WhatsApp messages from clients and pilots within one working day. Anything about money goes to the Owner.
2. Deal with anything the worker passed up: bad reviews, complaints, group admins asking us to stop.
3. Read the worker's daily report. Compare the numbers with the counts on **Job Radar**. Open a few posted comments to check they were edited and follow the rules.
4. Once a week, give out radar posts to workers and confirm the worker's pay to the Owner.`,
  },
  {
    kind: "task",
    sort_order: 240,
    title: "Manager: cold email and sending domains",
    how_often: "Weekly, daily once sending starts",
    summary: "Send the claim-profile emails to the companies the nightly finder found, and keep the mailboxes healthy.",
    body: `1. Open **Outreach**. The finder adds companies every night. Run the legal check and send a batch to Instantly. Never send before the warm-up has finished and the postal address is in the footer.
2. In Instantly, answer replies the same day and watch the bounce rate. Above about 3%, pause and tell the Owner.
3. When the worker retires a blacklisted domain, ask the Owner to buy a replacement, add it on **Sending domains** and start its warm-up.`,
  },
  {
    kind: "task",
    sort_order: 250,
    title: "Manager: search engines and site upkeep",
    how_often: "Weekly",
    summary: "Keep Google and Bing seeing the site, and keep the handbook and facts up to date.",
    body: `- After a big site update, press **Ping search engines** on the admin home page.
- Once a week, look at Google Search Console and Bing Webmaster Tools for errors and new searches.
- When you find new work only a person can do, add it to this handbook.
- Every 6 months, check each country's drone rules and certification fees are still right, and ask for the site to be updated.
- After an outside test round, delete the test data with the SQL in the testing doc.`,
  },

  // ---------------------------------------------------------------------------
  // Rules
  // ---------------------------------------------------------------------------
  {
    kind: "rule",
    sort_order: 10,
    title: "Be honest about who you are",
    how_often: null,
    summary: "Always say you are from Hire a Drone. Never pretend to be a customer, a pilot, or a different person.",
    body: `- Say "I'm from Hire a Drone" or "I work with Hire a Drone" in every reply.
- Never write fake reviews, fake recommendations or "I used them and they were great".
- Never make extra accounts, borrow accounts or buy accounts. Use only your own real accounts and the ones we give you.
- Never use apps or tools that post, comment, like or message for you. Every post is typed or pasted by you, one at a time.`,
  },
  {
    kind: "rule",
    sort_order: 20,
    title: "Only send a private message when invited",
    how_often: null,
    summary: "Reply in public. Send a DM only if the person asks for one or the post says 'DM me'.",
    body: `Sending private messages to people who did not ask is spam, and it is how accounts get banned. Comment in public first. If they reply "message me" or the post says "DM me", then a short private message is fine.`,
  },
  {
    kind: "rule",
    sort_order: 30,
    title: "Edit every reply and follow the group rules",
    how_often: null,
    summary: "Never post the same text twice. Read each group's rules before posting.",
    body: `- Change every draft so it fits the post. Copying the same text again and again looks like a bot and gets removed.
- Follow each group or subreddit's rules. If links are banned, leave the link out and offer to send it.
- If a moderator removes a reply or warns you, stop posting there and tell a manager.`,
  },
  {
    kind: "rule",
    sort_order: 40,
    title: "No more than about 20 replies a day per account",
    how_often: null,
    summary: "Slow and real beats fast and banned. Space replies out over the day.",
    body: `Post at most about 20 replies a day from one account, with a few minutes between them. If a platform shows a warning, a captcha or "you're doing that too much", stop for the day and tell a manager. Never try to get around a block.`,
  },
  {
    kind: "rule",
    sort_order: 50,
    title: "Never promise prices, dates or pilots",
    how_often: null,
    summary: "Pilots set their own prices. You can share our price guide, not a quote.",
    body: `Say things like "pilots near you send quotes, usually within a day" and share the price guide for their country (for example https://hireadrone.co/uk/drone-service-prices). Never say "it will cost £X", "a pilot can come tomorrow" or "we guarantee". Money questions go to a manager.`,
  },
  {
    kind: "rule",
    sort_order: 55,
    title: "A blacklisted domain is a warning, not just a cost",
    how_often: null,
    summary: "Retire it, then tell a manager what caused it. Never buy or set up a new domain yourself.",
    body: `A domain gets blacklisted when people mark our emails as spam or we send too many. Swapping in a new domain without fixing the cause gets the next one blacklisted too, and can get us fined.

- Never buy a domain or create mailboxes yourself. Managers decide if a new domain is needed.
- Always write the likely cause when you retire a domain (too many emails a day, a bad list, many spam reports, a missing record).
- If two domains are blacklisted in the same month, tell a manager straight away so sending is slowed down.`,
  },
  {
    kind: "rule",
    sort_order: 60,
    title: "Keep people's details private",
    how_often: null,
    summary: "Do not copy people's phone numbers, emails or addresses anywhere except the admin panel.",
    body: `- Do not save customers' details on your phone, in a spreadsheet or in WhatsApp.
- Never share your admin password. If you think someone has seen it, tell a manager so they can make a new one.
- Do not take screenshots of customer details except to show a manager a problem.`,
  },

  // ---------------------------------------------------------------------------
  // Guides
  // ---------------------------------------------------------------------------
  {
    kind: "guide",
    sort_order: 5,
    title: "Ask the Manager AI when you are stuck",
    how_often: null,
    summary: "An AI manager that knows this whole handbook. Ask it anything about your work, any time of day.",
    body: `Open **Ask the manager** in the admin menu.

- Type your question in your own words, for example "How do I get the link to my comment?" or "What should I do first today?", and press **Ask**.
- It knows the handbook, your numbers for today and anything it has asked you to fix.
- It cannot press buttons for you. It explains what to do.
- For money, refunds, complaints, a group admin asking us to stop, or a warning from Facebook or Reddit: stop and tell your human manager the same day. The Manager AI will say the same.

The Manager AI also checks the work every morning. If it asks you to fix something, you see it at the top of the **Ask the manager** page.`,
  },
  {
    kind: "guide",
    sort_order: 10,
    title: "Your first day: signing in",
    how_often: null,
    summary: "How to sign in to the admin panel and find your work.",
    body: `Your manager sends you a sign-in link, your email and a password.

1. Open https://hireadrone.co/admin on your phone or computer.
2. Type your email and password and press **Sign in**.

![The sign-in page](/handbook/sign-in.png)

3. You land on **Job Radar**. The **Handbook** button at the top opens this page.

![The Job Radar page](/handbook/radar-queue.png)

If the password stops working, ask your manager for a new one. They can make one in a few seconds.`,
  },
  {
    kind: "guide",
    sort_order: 20,
    title: "How to reply to a post",
    how_often: null,
    summary: "From reading a post to marking it done, with pictures.",
    body: `Each card shows where the post is from, what the person wrote, and a reply drafted for you.

![A post card with its drafted reply](/handbook/lead-card.png)

1. Read the post. Press **Show the whole post** if it is long.
2. Click in the reply box and edit it. Use their name if you can see it, and answer what they asked.
3. Press **Copy reply & open post**. The reply is copied and the post opens in a new tab.
4. Sign in to the site with your own account if asked, paste the reply as a comment and post it.
5. Copy the link to your comment (see **Getting the link to your comment**).
6. Come back to the radar tab. A box has opened under the buttons: paste the link there and press **Save as done**.

![Pasting the comment link and pressing Done](/handbook/done-link.png)

Keep the hireadrone.co link that is already in the reply: it shows us which replies bring in jobs.`,
  },
  {
    kind: "guide",
    sort_order: 30,
    title: "Getting the link to your comment",
    how_often: null,
    summary: "We use the link to check your work and to come back for follow-ups.",
    body: `- **Reddit:** under your comment press **Share**, then **Copy link**.
- **Facebook:** press the time under your comment (for example "1m"). The page reloads on your comment. Copy the address from the browser bar.
- **Bluesky:** press the three dots on your reply, then **Copy link to post**.
- **Nextdoor:** press the three dots on your comment, then **Copy link** (if there is no option, copy the post's link instead).
- **Other websites:** copy the address of the page your comment is on.

If you cannot get a link, leave the box empty and still press **Save as done** (or **Done, I posted it**). The link is helpful, not required.`,
  },
  {
    kind: "guide",
    sort_order: 40,
    title: "Adding a post you found yourself",
    how_often: null,
    summary: "Use the paste box for posts from Facebook groups, Nextdoor, WhatsApp and anywhere else.",
    body: `![The paste box on the Job Radar page](/handbook/paste-box.png)

1. Copy the whole text of the post.
2. On the Job Radar page, paste it in **The post**, in the **Found a job post yourself?** box.
3. Paste the link to the post if you have one, and say where it was (for example "Facebook: Leeds Community Group").
4. Press **Draft a reply**. In a few seconds the post appears at the top of **To reply** with a drafted reply.`,
  },
  {
    kind: "guide",
    sort_order: 50,
    title: "Checking for answers (follow-ups)",
    how_often: null,
    summary: "How the Follow-ups tab works.",
    body: `![The Follow-ups tab](/handbook/followups.png)

The **Follow-ups** tab lists comments you posted that are due a check: the first check a day after you post, then every two days, up to four times.

1. Press **Open my comment**.
2. If anyone answered, reply to them, then press **Answered a reply**.
3. If nobody answered, press **Checked, no new replies**.

A comment drops off the list after four checks or two weeks.`,
  },
  {
    kind: "guide",
    sort_order: 55,
    title: "How to retire a blacklisted domain",
    how_often: null,
    summary: "Pause it in Instantly, cancel it at the email provider, then mark it retired.",
    body: `Do these in order, the same day the domain is marked **Blacklisted**.

## 1. Pause it in Instantly

1. Sign in to Instantly with the login your manager gave you.
2. Open **Email accounts**.
3. Find every mailbox on the domain (for example everything ending in @the-domain.com).
4. Tick them, then choose **Pause**. Check that no campaign still uses them.

## 2. Cancel it at the email provider (IONOS)

1. Sign in to IONOS with the login your manager gave you.
2. Open **Menu**, then **Contracts** (or **Billing**, then **Contracts**).
3. Open the contract for that domain and its email package.
4. Choose **Cancel contract** and confirm. Cancel both the domain and the email package if they are separate.
5. Take a screenshot of the cancellation confirmation and send it to your manager.

If the domain is on Google Workspace instead, do not cancel anything. Tell your manager, who handles Google.

## 3. Mark it retired

On the **Sending domains** page, tick both steps on the domain, write what you think caused it, and press **Mark as retired**.`,
  },
  {
    kind: "guide",
    sort_order: 60,
    title: "Good replies and bad replies",
    how_often: null,
    summary: "Examples to copy the style of.",
    body: `**Post:** "Anyone know a drone pilot in Bristol? Need photos of our roof before winter."

**Good reply:**

> Hi Sarah, I'm from Hire a Drone. You can post the roof job free and local pilots send you quotes, usually within a day. A roof check from the air means nobody needs to climb up. Here's the form: (link). Happy to answer any questions.

Why it works: uses her name, answers her exact need, says who we are, one link, no pressure.

**Bad reply:**

> BEST DRONE SERVICES!!! Cheapest prices guaranteed, DM me now!!! (link) (link)

Why it fails: shouting, a promise we cannot keep, asks for a DM nobody offered, two links, and nothing about her roof.`,
  },
  {
    kind: "guide",
    sort_order: 70,
    title: "Answers to common questions",
    how_often: null,
    summary: "Facts to use when people ask about Hire a Drone.",
    body: `- **What is Hire a Drone?** A website where people post a drone job for free and local, checked pilots send quotes.
- **Does it cost the customer anything?** Posting a job and getting quotes is free. They agree the price with the pilot they choose.
- **Where do you work?** UK, Ireland, Canada, Australia, Germany, South Africa, the UAE and Nigeria.
- **What jobs?** Roof and building inspections, property and estate agent photos, weddings and events, surveys and mapping, construction progress, farming, and more. List: https://hireadrone.co/services
- **How much does it cost?** It depends on the job. Price guides: https://hireadrone.co/uk/drone-service-prices (change "uk" for other countries: ie, ca, au, de, za, ae, ng).
- **Are the pilots legal?** Pilots must hold the licence and insurance their country requires. Rules by country: https://hireadrone.co/uk/drone-regulations
- **I'm a pilot, how do I join?** https://hireadrone.co/pilots

If someone asks something not here, say you will find out, and ask a manager.`,
  },
];

// ---------------------------------------------------------------------------
// Safe, small markdown: the handbook is written by admins, but we still never
// inject HTML. Supports headings (##, ###), bullets (-), numbered steps (1.),
// quotes (>), images ![alt](/path), links [text](url), bare https links and **bold**.
// ---------------------------------------------------------------------------

export type Inline =
  | { type: "text"; value: string }
  | { type: "bold"; value: string }
  | { type: "link"; text: string; href: string };

export type Block =
  | { type: "heading"; level: 2 | 3; inline: Inline[] }
  | { type: "paragraph"; inline: Inline[] }
  | { type: "bullets"; items: Inline[][] }
  | { type: "steps"; items: Inline[][] }
  | { type: "quote"; lines: Inline[][] }
  | { type: "image"; alt: string; src: string };

/** Only links to our own pages, https sites or mailto are kept. */
export function safeHref(href: string): string | null {
  const value = href.trim();
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  if (/^https:\/\/[^\s]+$/i.test(value) || /^mailto:[^\s]+$/i.test(value)) return value;
  return null;
}

const INLINE_PATTERN = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(https:\/\/[^\s)]+[^\s).,!?:;])/g;

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ type: "text", value: text.slice(last, index) });
    if (match[1] !== undefined) {
      parts.push({ type: "bold", value: match[1] });
    } else if (match[2] !== undefined) {
      const href = safeHref(match[3]);
      parts.push(href ? { type: "link", text: match[2], href } : { type: "text", value: match[2] });
    } else if (match[4] !== undefined) {
      parts.push({ type: "link", text: match[4], href: match[4] });
    }
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ type: "text", value: text.slice(last) });
  return parts;
}

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ type: "paragraph", inline: parseInline(paragraph.join(" ")) });
    paragraph = [];
  };

  for (const raw of source.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    const previous = blocks[blocks.length - 1];
    if (!line) {
      flush();
      continue;
    }
    const image = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    const heading = line.match(/^(#{2,3})\s+(.*)$/);
    const bullet = line.match(/^[-*]\s+(.*)$/);
    const step = line.match(/^\d+[.)]\s+(.*)$/);
    const quote = line.match(/^>\s?(.*)$/);
    if (image) {
      flush();
      const src = safeHref(image[2]);
      if (src) blocks.push({ type: "image", alt: image[1], src });
    } else if (heading) {
      flush();
      blocks.push({ type: "heading", level: heading[1].length === 2 ? 2 : 3, inline: parseInline(heading[2]) });
    } else if (bullet) {
      flush();
      if (previous?.type === "bullets") previous.items.push(parseInline(bullet[1]));
      else blocks.push({ type: "bullets", items: [parseInline(bullet[1])] });
    } else if (step) {
      flush();
      if (previous?.type === "steps") previous.items.push(parseInline(step[1]));
      else blocks.push({ type: "steps", items: [parseInline(step[1])] });
    } else if (quote) {
      flush();
      if (previous?.type === "quote") previous.lines.push(parseInline(quote[1]));
      else blocks.push({ type: "quote", lines: [parseInline(quote[1])] });
    } else {
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}

/** Turn a title into an anchor id for links inside the handbook. */
export function anchorFor(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}
