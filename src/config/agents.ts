/**
 * The two AI agents.
 *
 * Worker AI: does the jobs that can be automated (rescuing jobs nobody quoted,
 * checking sending domains, checking the site is up, telling search engines
 * about new pages). It only uses the fixed list of actions in
 * src/lib/agents/worker.ts. It never spends or gives money or credits, never
 * deletes anything and never messages a client or pilot directly.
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
