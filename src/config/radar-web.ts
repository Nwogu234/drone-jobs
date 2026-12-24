/**
 * Job Radar web search: searches the open web (through the Brave Search API)
 * for fresh public posts where someone asks for a drone pilot. This finds the
 * same kind of public Facebook group, Reddit, Nextdoor and forum posts that
 * Google Alerts finds, but for many more phrases and every day.
 *
 * Cost: Brave charges $5 per 1,000 searches and gives a $5 credit every month
 * (prepaid, so nothing is charged unless credits are bought). The same key is
 * used by job rescue, so the radar keeps to RADAR_WEB_SEARCHES_PER_DAY.
 */

import type { ServiceSlug } from "@/config/services";

export interface WebSearchQuery {
  q: string;
  /** Two-letter Brave country code, to favour results from one country. Brave has no IE, AE or NG: it refuses the search. */
  country?: string;
  /** Finds public tenders and requests for quotations, not posts by people. */
  tender?: boolean;
}

/**
 * Each scan takes the next few searches in turn, so every one runs every
 * couple of days. Quotes mean "this exact phrase". Add or remove freely.
 */
export const RADAR_WEB_QUERIES: WebSearchQuery[] = [
  // Anywhere: hire-intent phrases
  { q: '"looking for a drone pilot"' },
  { q: '"need a drone pilot"' },
  { q: '"drone pilot needed"' },
  { q: '"looking for a drone operator"' },
  { q: '"looking for someone with a drone"' },
  { q: '"need someone with a drone"' },
  { q: '"anyone with a drone"' },
  { q: '"recommend a drone pilot"' },
  { q: '"recommend a drone photographer"' },
  { q: '"looking for a drone photographer"' },
  { q: '"looking for a drone videographer"' },
  { q: '"need drone footage"' },
  { q: '"hire a drone pilot"' },
  { q: '"drone roof inspection" recommend' },
  { q: '"drone survey" quote needed' },
  // Where the posts that turned into finds so far came from
  { q: 'site:facebook.com/groups "drone pilot" needed' },
  { q: 'site:facebook.com/groups "looking for" drone photos' },
  { q: 'site:reddit.com "drone pilot" required' },
  { q: 'site:nextdoor.com drone recommend' },
  { q: 'site:mavicpilots.com "looking for" pilot' },
  // LinkedIn public posts, as a search engine shows them (no LinkedIn login or scraping)
  { q: 'site:linkedin.com/posts "looking for a drone pilot"' },
  { q: 'site:linkedin.com/posts "drone pilot" needed' },
  { q: 'site:linkedin.com/posts "drone operator" required' },
  // Classifieds and gig posts
  { q: 'site:gumtree.com "drone" wanted' },
  { q: 'site:craigslist.org "drone pilot" gig' },
  // UK and Ireland (no finds there yet)
  { q: '"drone pilot" recommend', country: "GB" },
  { q: '"anyone know a drone"', country: "GB" },
  { q: '"looking for a drone"', country: "GB" },
  { q: 'site:mumsnet.com drone recommend', country: "GB" },
  { q: '"drone" "can anyone recommend" Ireland' },
  // Other languages (the reply writer answers in the post's language)
  { q: '"busco piloto de dron"' },
  { q: '"procuro piloto de drone"' },
  { q: '"cherche pilote de drone"' },
  { q: '"Drohnenpilot gesucht"' },
];

/** Most web searches the radar makes in one day (about 720 a month, inside the $5 monthly credit). */
export const RADAR_WEB_SEARCHES_PER_DAY = 24;

/** Web searches made in one scan. Scans run several times a day. */
export const RADAR_WEB_SEARCHES_PER_SCAN = 8;

/**
 * Searches around signed-up pilots (src/lib/radar/pilot-areas.ts) come first:
 * up to this many of each scan's searches, each search at most once a day.
 */
export const RADAR_PILOT_SEARCHES_PER_SCAN = 5;

/** Posts found by those searches read first by the reply writer in one scan, so other finds cannot crowd them out. */
export const RADAR_PILOT_POSTS_FIRST = 15;

/** Larger towns near a pilot that are searched as well as their own. */
export const RADAR_PILOT_NEARBY_TOWNS = 2;

/** Extra searches for a country with a pilot in it. */
export const RADAR_COUNTRY_QUERIES: Record<string, WebSearchQuery[]> = {
  za: [
    // Public buyers ask for drone flights here every month (inspections, surveys, council mapping).
    { q: "site:tenderbulletins.co.za drone inspection", country: "ZA", tender: true },
    { q: "site:tenderbulletins.co.za drone survey mapping", country: "ZA", tender: true },
    { q: "site:tenders-sa.org/sa-tenders/tender drone aerial", country: "ZA", tender: true },
    { q: "site:tenderalerts.co.za drone aerial", country: "ZA", tender: true },
    { q: "site:gumtree.co.za drone wanted", country: "ZA" },
  ],
};

/**
 * What people call each service when they ask for it. Searched in public
 * Facebook groups for the services a pilot lists: on 24 Dec 2026 the same words
 * searched on the open web gave almost only other drone companies' websites.
 */
export const RADAR_SERVICE_WORDS: Record<ServiceSlug, string> = {
  "roof-inspection": "roof inspection",
  "thermal-solar": "solar panels thermal",
  "construction-progress": "construction site progress",
  "aerial-photography": "property photos",
  "lidar-topographic": "land survey mapping",
  "wedding-event-filming": "wedding event video",
  "film-tv-production": "film shoot",
  "gutter-chimney-inspection": "gutter chimney",
  "facade-inspection": "building inspection",
  "insurance-claims-survey": "storm damage insurance",
  "wind-turbine-inspection": "wind turbine inspection",
  "telecom-mast-inspection": "tower mast inspection",
  "power-line-inspection": "power line inspection",
  "bridge-inspection": "bridge dam inspection",
  "confined-space-inspection": "tank inspection indoor",
  "stockpile-volume-survey": "stockpile quarry volume",
  "3d-modelling": "3D model scan",
  "agricultural-survey": "farm crop",
  "crop-spraying": "crop spraying",
  "tree-survey": "trees game count",
};

/** Countries Brave can favour (checked 24 Dec 2026). */
export const BRAVE_COUNTRIES = ["GB", "US", "CA", "AU", "DE", "ZA"];

/**
 * Brave's own date filter ("pw" = past week, "pm" = past month). Left empty:
 * on 14 Dec 2026 the first live scan ran 8 searches with "pw" and got 0
 * results, because Brave knows no date for most Facebook and forum posts and
 * the filter drops them. Old posts are still dropped by RADAR_MAX_AGE_DAYS
 * when a date is known, and the reply writer drops posts older than about a month.
 */
export const RADAR_WEB_FRESHNESS = "";
