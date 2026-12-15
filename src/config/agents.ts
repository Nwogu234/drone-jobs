/**
 * The two AI agents.
 *
 * Worker AI: does the jobs that can be automated (rescuing jobs nobody quoted,
 * checking sending domains, checking the site is up, telling search engines
 * about new pages). It only uses the fixed list of actions in
 * src/lib/agents/worker.ts. It never spends or gives money or credits and never
 * messages a client or pilot directly. With the owner's go (outreach autopilot
 * switch) it runs the claim and job rescue cold email campaigns.
 *
 * Manager AI: checks the Worker AI and the human workers every day, answers
 * human workers' questions, reviews their daily reports and writes the
 * owner's briefing. It reports and flags; people make the final decisions.
 */

export type AgentName = "worker" | "manager";

export const AGENT_LABELS: Record<AgentName, string> = {
  worker: "Worker AI",
  manager: "Manager AI",
};

/** Claude model for both agents. */
export const AGENT_MODEL = process.env.AGENT_MODEL || "claude-opus-5-5";

/** A job with no quote this long after it was posted gets rescued. */
export const RESCUE_AFTER_HOURS = 24;
/** Jobs older than this are left alone (the client has likely moved on). */
export const RESCUE_MAX_AGE_DAYS = 7;
/** At most this many jobs rescued per run, to keep cold email slow and careful. */
export const RESCUES_PER_RUN = 3;

/** Pages the Worker AI opens to check the site works. */
export const HEALTH_PAGES = ["/", "/join", "/pilots", "/uk/london", "/guides", "/sitemap.xml"];
/** A page slower than this counts as slow. */
export const SLOW_PAGE_MS = 6000;

/** Questions a human worker may ask the Manager AI per day. */
export const ASSISTANT_DAILY_LIMIT = 60;

/** Manual runs ("Run now") allowed per agent per hour. */
export const MANUAL_RUNS_PER_HOUR = 4;

/**
 * Cold email ramp for the outreach mailboxes (clemence@ and clem@ on
 * gethireadrone.co, warm-up started 28 Nov 2026). New emails a day per mailbox,
 * by days since warm-up started: gentle at first, full volume from week 6.
 */
export const OUTREACH_WARMUP_STARTED = "2026-11-28";
export const OUTREACH_RAMP: { fromDay: number; perMailbox: number }[] = [
  { fromDay: 0, perMailbox: 10 },
  { fromDay: 21, perMailbox: 15 },
  { fromDay: 28, perMailbox: 20 },
  { fromDay: 35, perMailbox: 25 },
  { fromDay: 42, perMailbox: 30 },
];
/**
 * The United States has its own claim campaign (US hours, advertisement line).
 * Each day the mailboxes' claim emails are split between it and the
 * UK/Ireland/Canada/Australia campaign by where uncovered demand is
 * (src/lib/demand.ts), never less than the minimum share and never more
 * than the maximum, so neither side stops. With no demand data: half each.
 */
export const US_SHARE_MIN = 0.25;
export const US_SHARE_MAX = 0.75;
/** Job rescue emails share the mailboxes; they get this many a day in total. */
export const RESCUE_DAILY_LIMIT = 6;
/**
 * Auto-pause when, after at least OUTREACH_MIN_SENT emails, either rate is above its limit
 * AND at least OUTREACH_MIN_BOUNCES bounces (or OUTREACH_MIN_UNSUBSCRIBES opt-outs) have
 * happened. Without the count, 2 bounces in 47 emails (4.3%) paused everything on
 * 11 Dec 2026: at that volume one address is 2%, which is noise, not a sign of a bad list.
 * Instantly calls 2-5% a warning and over 5% harmful (instantly.ai/blog/email-bounce-rates).
 */
export const OUTREACH_MIN_SENT = 40;
export const OUTREACH_MIN_BOUNCES = 5;
export const OUTREACH_MIN_UNSUBSCRIBES = 3;
export const OUTREACH_MAX_BOUNCE_RATE = 0.04;
export const OUTREACH_MAX_UNSUBSCRIBE_RATE = 0.03;
