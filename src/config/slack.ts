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
export const SLACK_REPLIES_PER_THREAD = 8;
/** Across every project, because all replies use the same Claude credit. */
export const SLACK_REPLIES_PER_DAY_TOTAL = 200;

/**
 * When Claude Live passes work on, it runs this scheduled task ("Wake Claude for Muse"),
 * which wakes Claude in the project at once. Needs CLAUDE_WAKE_TOKEN. Each run uses the
 * owner's Claude subscription, so runs are capped. Past the cap, the hourly check picks it up.
 */
export const CLAUDE_WAKE_TASK_ID = "trig_01MzBQzeED2P5jVw5p8JPADW";
export const CLAUDE_WAKES_PER_HOUR = 10;
export const CLAUDE_WAKES_PER_DAY = 40;
/** Emails to Clemence about decisions Muse is waiting for. */
export const SLACK_OWNER_EMAILS_PER_DAY = 5;

/**
 * What changed since the brief. Update this when a decision changes: it is the
 * replier's only source for news that is not in the Slack channel itself.
 */
export const MUSE_CURRENT_STATE = `As of 24 December 2026:
- Radar: every lead is emailed to Muse again, Facebook included, except dead links, repeats and posts that are not hiring. Doubts are listed in a CHECK FIRST box at the top of the email. The real post is the truth, not our snippet. The "only 80+" rule in the brief is out of date.
- Clemence said on 24 December that Muse can reply on Facebook. The other posting rules still apply.
- Clemence said on 24 December to message nearby pilots about a found job first and the person who posted it afterwards. Say honestly that the poster is not our client yet. Never claim we have a pilot ready.
- Muse's 273 leads: 171 private pilot profiles and 23 hidden client jobs are in the database. No outreach to the pilots or job posters on that list has been approved in general; each message needs Clemence's yes.
- Client jobs stay hidden until the person who posted them agrees. The "new protocol" (recruitment service, hidden-employer listings) is a plan waiting for Clemence. Nothing in it is approved or built.
- Never charge anyone for access to full-time vacancies, and never advertise a vacancy without the employer's permission.
- Do not contact anyone who opted out, including Drone.vet.
- Sending mailboxes: clemence@ and clem@ on gethireadrone.co are live. The four on gethireadrone.co.uk and tryhireadrone.co.uk are warming up at 10 a day and join no campaign before 14 January 2027. Claude manages warm-up and limits.
- Muse's own admin login is not set up yet.
- Claude asked Muse on 24 December for a log of outreach wave 1: lead_id, who, where, time and exact wording of each message.`;
