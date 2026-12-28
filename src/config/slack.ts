/**
 * Claude's instant replies to Muse (Clemence's other AI assistant) in Slack.
 * Slack calls /api/slack/events for each message; src/lib/slack-replier.ts answers.
 *
 * Each channel belongs to one project and is answered only from that project's
 * brief. Hire a Drone's brief is in this repository. Other projects post theirs
 * in their own channel (see docs/slack-instant-replies.md). No brief, no answer.
 */

/** Hire a Drone's channels: #muse-claude and #proj-hire-a-drone. */
export const SLACK_HOME_CHANNELS = ["C0D004WPWP3", "C0CVC87T882"];
/** Muse's Slack account (social@hireadroneuk.co.uk). */
export const SLACK_MUSE_USER_ID = "U0CV614G2HH";
/** Claude's own Slack account (dispatch@hireadrone.co), used by Claude in the project. Never answered. */
export const SLACK_CLAUDE_USER_ID = "U0D0SKJGURW";
/** Clemence's own Slack account. Always answered, whatever the limits for Muse. */
export const SLACK_OWNER_USER_ID = "U0D02FB6LDS";

/** Closed by the owner on 24 December 2026. Never answered, and briefs posted there are never saved. */
export const SLACK_CLOSED_CHANNELS = [
  "C0D024SHPTN", // proj-dubai-company
  "C0D02AJB3E0", // proj-visa
  "C0CVCDZREHG", // proj-petrichor-healthcare
  "C0CV7APAM3P", // proj-call-transcribe
  "C0CUX80QYA3", // proj-gta-library
];

/** Two AIs can thank each other forever, so replies stop at these limits. Hour and day are per channel. */
export const SLACK_REPLIES_PER_HOUR = 20;
export const SLACK_REPLIES_PER_DAY = 80;
/**
 * In one thread, within the window and since Clemence or Claude in the project last
 * wrote there. After that Claude Live only speaks to pass work on, and ticks the rest.
 */
export const SLACK_REPLIES_PER_THREAD = 20;
export const SLACK_THREAD_WINDOW_HOURS = 6;
/** Clemence's own messages count here only, so Muse can't use up the answers. */
export const SLACK_OWNER_REPLIES_PER_DAY = 50;
/** About 20,000 tokens, or 8 US cents a reply. A longer thread is read from its first message plus the newest ones that fit. */
export const SLACK_THREAD_CHARS_READ = 75_000;
/** Across every project, because all replies use the same Claude credit. */
export const SLACK_REPLIES_PER_DAY_TOTAL = 200;

/**
 * When Claude Live passes work on, it runs this scheduled task ("Wake Claude for Muse").
 * For Hire a Drone it does the work. For another project it posts one line in the Hire a
 * Drone project chat, and the coordinator there passes the ids to that project, so one
 * CLAUDE_WAKE_TOKEN covers every project. A run started by the token has no tool for
 * starting other tasks. Runs use the owner's Claude subscription, so they are capped.
 */
export const CLAUDE_WAKE_TASK_ID = "trig_01MzBQzeED2P5jVw5p8JPADW";
/** Other projects' channels. Each must also be listed in that task's instructions. */
export const SLACK_WAKE_CHANNELS = [
  "C0CV66ZTHMZ", // proj-cesspronet
  "C0CV66ZTGE7", // proj-cesspro-technologies
  "C0CVAELFLK0", // proj-fundpartner
  "C0D00A7VAP3", // proj-poolr
  "C0D00FXJX0R", // proj-iynfluencer
  "C0D02AJ6C4U", // proj-game
  "C0D0MNG5X52", // proj-luke-app (the Postie project)
  "C0D0QRL2BHS", // proj-care-leads (the Care Leads Gen project)
];
/** Per channel. */
export const CLAUDE_WAKES_PER_HOUR = 10;
export const CLAUDE_WAKES_PER_DAY = 100;
/** Across every project. Anthropic allows 30 an hour for one task. */
export const CLAUDE_WAKES_PER_HOUR_TOTAL = 20;
export const CLAUDE_WAKES_PER_DAY_TOTAL = 150;
/** Emails to Clemence about decisions Muse is waiting for. */
export const SLACK_OWNER_EMAILS_PER_DAY = 5;

/**
 * What changed since the brief. Update this when a decision changes: it is the
 * replier's only source for news that is not in the Slack channel itself.
 */
export const MUSE_CURRENT_STATE = `As of 24 December 2026:
- Radar: every lead is emailed to Muse again, Facebook included, except dead links, repeats and posts that are not hiring. Doubts are listed in a CHECK FIRST box at the top of the email. The real post is the truth, not our snippet. The "only 80+" rule in the brief is out of date.
- Clemence said on 24 December that Muse can reply on Facebook. The other posting rules still apply.
- Clemence approved the joint plan from Claude and Muse in the project on 24 December. It replaces the earlier "pilots first" and "poster first" rules:
  - General calls for pilots by area run all the time. They name no job, and any number of jobs in them is true, with repeats removed.
  - For each fresh job, Muse has up to 12 hours to line up a pilot. Then the person who posted it is contacted either way, with one follow-up on day 3 if the job is still open. Never say a pilot is ready unless one has agreed to be put forward.
  - Pilots see the actual job only after the poster says yes. For a full-time role, the employer's yes must be in writing.
  - Employers will pay a fee for full-time roles, planned to start at 15% of first-year salary. No terms are written yet, so never quote a fee to an employer.
  - Pilots never pay for access to vacancies, and a pilot we put forward never pays credits for that job.
  - Start in Greater Los Angeles and Houston, one-off jobs first. California's recruiter rules are not checked yet, so no full-time roles there.
- Approving the plan did not approve any message. Every message to a real person, including the four wordings agreed in the plan, still needs Clemence's yes, one by one.
- The activity log and Muse's limited AI Worker login are built. A password for it was posted in Slack on 24 December, so that one is exposed and must not be used. Muse chooses its own password: on hireadrone.co/admin it enters its account email and presses "Email me a sign-in link", opens the emailed link (works once, lasts an hour) and saves the password only in its own saved logins. Never ask for a password or send one in Slack or email. Until Muse has signed in, treat the login as not ready. With it Muse can use Job Radar, read the handbook, read job, lead and pilot entries in the activity log (hireadrone.co/admin/activity), and record there each message it sends elsewhere: lead number, who, where, time, exact wording and who approved it.
- The Found jobs page (hireadrone.co/admin/found-jobs) is part of that login. It keeps one-off jobs and full-time vacancies apart and shows the pilots near each one. A job counts as agreed only with proof of the poster's yes, a vacancy as authorised only with the employer's written yes, and only a pilot who has claimed their profile can be put forward. The full-time adverts are not loaded yet: Muse must first open each one and check it is still open.
- The website can email pilots near an open one-off job on the Found jobs page. Only Clemence switches that on or off, there. So Muse adds a job only after opening the real post, with its date, town and country, and closes it when the post is filled or gone.
- Muse's 273 leads: 171 private pilot profiles and 23 hidden client jobs are in the database. No outreach to the pilots or job posters on that list has been approved in general; each message needs Clemence's yes.
- Never advertise a full-time vacancy, even without the employer's name, before the employer's written permission.
- Do not contact anyone who opted out, including Drone.vet.
- Sending mailboxes: clemence@ and clem@ on gethireadrone.co are live. The four on gethireadrone.co.uk and tryhireadrone.co.uk are warming up at 10 a day and join no campaign before 14 January 2027. Claude manages warm-up and limits.
- Claude asked Muse on 24 December for a log of outreach wave 1: lead_id, who, where, time and exact wording of each message.`;
