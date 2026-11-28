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
