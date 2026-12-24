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

export interface WebSearchQuery {
  q: string;
  /** Two-letter Brave country code, to favour results from one country. */
  country?: string;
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
  { q: '"drone" "can anyone recommend"', country: "IE" },
  // South Africa, where our first signed-up pilot works (4 finds by 24 Dec 2026, none of them a job)
  { q: '"drone pilot" needed South Africa', country: "ZA" },
  { q: '"looking for a drone" Cape Town OR Stellenbosch OR "Western Cape"', country: "ZA" },
  { q: '"looking for a drone" Johannesburg OR Pretoria OR Gauteng', country: "ZA" },
  { q: '"looking for a drone" Durban OR "KwaZulu-Natal" OR "Eastern Cape"', country: "ZA" },
  { q: 'site:facebook.com/groups drone needed "South Africa"', country: "ZA" },
  { q: 'site:gumtree.co.za drone wanted', country: "ZA" },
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
 * Brave's own date filter ("pw" = past week, "pm" = past month). Left empty:
 * on 14 Dec 2026 the first live scan ran 8 searches with "pw" and got 0
 * results, because Brave knows no date for most Facebook and forum posts and
 * the filter drops them. Old posts are still dropped by RADAR_MAX_AGE_DAYS
 * when a date is known, and the reply writer drops posts older than about a month.
 */
export const RADAR_WEB_FRESHNESS = "";
