/**
 * Job Radar search setup: what it looks for on public social posts.
 * Change these words to widen or narrow what it finds.
 */

/** Searches run on Reddit and Bluesky. Each one is a separate search. */
export const RADAR_SEARCHES = [
  "need a drone pilot",
  "looking for a drone pilot",
  "looking for drone operator",
  "recommend drone photographer",
  "drone roof inspection",
  "drone survey quote",
  "aerial photography quote",
  "drone footage for wedding",
  "drone video of my property",
  "hire a drone",
];

/** A post must mention one of these... */
export const DRONE_WORDS = /\b(drones?|aerial|uav|quadcopter|dji|bird'?s[- ]eye|fpv)\b/i;

/** ...and sound like someone asking for help or a service. */
export const REQUEST_WORDS =
  /\b(need(ed|s)?|looking for|recommend(ation|ations)?|anyone know|does anyone|can anyone|who can|hire|hiring|quote|quotes|seeking|wanted|iso|for hire|price for|how much (would|does|to)|cost to)\b/i;

/** Posts that match these are almost never a job, so they are dropped before the reply writer sees them. */
export const SKIP_WORDS =
  /\b(for sale|selling|wts|fs:|crash(ed)?|firmware|flyaway|which drone should i buy|unboxing|giveaway|drone show tickets|military|strike|warfare)\b/i;

/** Posts older than this are ignored. */
export const RADAR_MAX_AGE_DAYS = 14;

/** Leads below this score are kept out of the queue. */
export const RADAR_MIN_CONFIDENCE = 50;

/** Most posts sent to the reply writer in one scan, to keep each scan quick and cheap. */
export const RADAR_MAX_CLASSIFY_PER_SCAN = 20;

/** Automatic scans wait at least this long between runs. */
export const RADAR_AUTO_SCAN_MINUTES = 30;
/** "Scan now" waits at least this long between runs. */
export const RADAR_MANUAL_SCAN_MINUTES = 5;

/** Follow-ups: check a posted comment for answers a day after posting, then every two days. */
export const FOLLOWUP_FIRST_HOURS = 24;
export const FOLLOWUP_EVERY_HOURS = 48;
/** Stop checking after this many checks, or this many days after posting. */
export const FOLLOWUP_MAX_CHECKS = 4;
export const FOLLOWUP_MAX_DAYS = 14;

/** True when a posted lead is due for a follow-up check. */
export function isFollowupDue(
  lead: { handled_at: string | null; followup_at?: string | null; followup_count?: number },
  now = Date.now(),
): boolean {
  if (!lead.handled_at) return false;
  const posted = new Date(lead.handled_at).getTime();
  if (now - posted > FOLLOWUP_MAX_DAYS * 86_400_000) return false;
  if ((lead.followup_count ?? 0) >= FOLLOWUP_MAX_CHECKS) return false;
  if (!lead.followup_at) return now - posted >= FOLLOWUP_FIRST_HOURS * 3_600_000;
  return now - new Date(lead.followup_at).getTime() >= FOLLOWUP_EVERY_HOURS * 3_600_000;
}
