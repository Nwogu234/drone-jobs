/**
 * Demand-led pilot recruiting: where jobs are appearing, and how hard the
 * Worker AI pushes recruiting there. Change these numbers to tune it.
 */

/** Real job briefs count as demand for this many days. */
export const DEMAND_BRIEF_DAYS = 45;
/** Job Radar finds (social posts asking for a drone pilot) count for this many days. */
export const DEMAND_RADAR_DAYS = 30;

/** Weight of one real job brief posted on the site. */
export const WEIGHT_BRIEF = 3;
/** Extra weight when that brief had no pilot in range. */
export const WEIGHT_BRIEF_UNMATCHED = 2;
/** Weight of one Job Radar find at 100% confidence (scaled by confidence). */
export const WEIGHT_RADAR = 1;

/** Signals closer than this are counted as one hotspot. */
export const HOTSPOT_RADIUS_KM = 40;
/** A draft profile this close to a hotspot is "near" it and is emailed first. */
export const NEAR_HOTSPOT_KM = 60;

/** Most place names looked up per run (OpenStreetMap asks for at most 1 a second). */
export const GEOCODE_PER_RUN = 15;

/** Hotspots the Worker AI searches for new pilots in each run. */
export const RECRUIT_HOTSPOTS_PER_RUN = 2;
/** The same hotspot is searched again only after this many days. */
export const RECRUIT_COOLDOWN_DAYS = 14;
/** Skip searching when this many unclaimed drafts are already near the hotspot. */
export const RECRUIT_ENOUGH_DRAFTS = 8;
/** Websites read per hotspot search. */
export const RECRUIT_SITES_PER_HOTSPOT = 12;
