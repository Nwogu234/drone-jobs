import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE } from "@/config/site";

/**
 * Backlink Radar: once a week, for two countries at a time, it
 *   1. searches Google in that country for drone-service searches (Apify
 *      "apify/google-search-scraper") and takes the marketplaces and drone
 *      firms that rank as that country's competitors,
 *   2. pulls the sites that link to those competitors (Apify
 *      "meridianlabs/backlink-checker", spam above 30 already removed),
 *   3. drops spam, our own links and sites that already link to us, scores
 *      the rest and writes one suggested next step and a draft message for
 *      each into the /admin/backlinks queue.
 *
 * Nothing is sent or submitted automatically. Google treats bought links,
 * link networks, comment spam and bot submissions as link spam, so a person
 * reads each draft and sends or lists it by hand.
 *
 * Apify runs take longer than one Vercel request, so the work is a small state
 * machine stored in `backlink_jobs` and pushed one step on by the daily cron
 * (or the "Run now" / "Check progress" buttons):
 *   serp_running -> links_running -> done
 */

const APIFY = "https://api.apify.com/v2";
const SERP_ACTOR = "apify~google-search-scraper";
const LINKS_ACTOR = "meridianlabs~backlink-checker";

/** Countries refreshed per weekly run. The free Apify plan allows 5 targets per backlink run. */
export const COUNTRIES_PER_RUN = 2;
/** Competitors checked per country. 2 countries x 2 + our own site = 5 targets. */
export const COMPETITORS_PER_COUNTRY = 2;
/** Linking sites fetched per competitor (strongest first). */
export const ROWS_PER_COMPETITOR = 25;
/** Days between automatic runs. */
export const RUN_EVERY_DAYS = 7;
/** Hard ceiling Apify may charge per run (USD), passed as maxTotalChargeUsd. */
export const MAX_CHARGE_PER_ACTOR_RUN_USD = 1.2;
/** Rough cost of one weekly run, shown in the admin page. */
export const ESTIMATED_RUN_COST_USD = 0.9;

const OUR_DOMAIN = new URL(SITE.url).hostname.replace(/^www\./, "");

export type ProspectKind = "directory" | "news" | "pilot_site" | "other";
export type ProspectStatus = "new" | "doing" | "done" | "skipped";

export interface BacklinkCountry {
  code: string;
  name: string;
  queries: string[];
  enabled: boolean;
  last_run_at: string | null;
}

export interface BacklinkProspect {
  id: string;
  country_code: string;
  domain: string;
  kind: ProspectKind;
  score: number;
  domain_rank: number | null;
  spam_score: number | null;
  competitors: string[];
  status: ProspectStatus;
  action: string;
  draft_subject: string | null;
  draft_body: string | null;
  first_seen_at: string;
  last_seen_at: string;
}

interface ApifyRunRef {
  id: string;
  datasetId: string;
  country?: string;
}

interface BacklinkJob {
  id: string;
  status: "serp_running" | "links_running" | "done" | "failed";
  countries: string[];
  serp_runs: ApifyRunRef[];
  links_run: ApifyRunRef | null;
  competitors: Record<string, string[]>;
  cost_usd: number;
  error: string | null;
  created_at: string;
}

export function isApifyConfigured(): boolean {
  return Boolean(process.env.APIFY_TOKEN);
}

// ---------------------------------------------------------------------------
// Apify REST helpers
// ---------------------------------------------------------------------------

async function apify<T>(path: string, init?: RequestInit): Promise<T> {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new Error("APIFY_TOKEN is not set in Vercel.");
  const res = await fetch(`${APIFY}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Apify ${res.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

async function startActor(actor: string, input: unknown): Promise<ApifyRunRef> {
  const out = await apify<{ data: { id: string; defaultDatasetId: string } }>(
    `/acts/${actor}/runs?maxTotalChargeUsd=${MAX_CHARGE_PER_ACTOR_RUN_USD}`,
    { method: "POST", body: JSON.stringify(input) },
  );
  return { id: out.data.id, datasetId: out.data.defaultDatasetId };
}

async function runState(runId: string, waitSecs: number): Promise<{ status: string; usd: number }> {
  const out = await apify<{ data: { status: string; usageTotalUsd?: number } }>(
    `/actor-runs/${runId}?waitForFinish=${waitSecs}`,
  );
  return { status: out.data.status, usd: Number(out.data.usageTotalUsd ?? 0) };
}

async function datasetItems<T>(datasetId: string): Promise<T[]> {
  return apify<T[]>(`/datasets/${datasetId}/items?clean=true&format=json&limit=5000`);
}

const FINISHED = new Set(["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"]);

// ---------------------------------------------------------------------------
// Domain rules (pure functions, unit-testable)
// ---------------------------------------------------------------------------

export function rootDomain(urlOrHost: string): string {
  let host = urlOrHost.trim().toLowerCase();
  try {
    if (host.includes("/")) host = new URL(host.startsWith("http") ? host : `https://${host}`).hostname;
  } catch {
    return "";
  }
  return host.replace(/^www\./, "").replace(/\.$/, "");
}

/** Big platforms that rank everywhere but are not competitors we can learn links from. */
const NOT_COMPETITORS = [
  "google.", "youtube.com", "facebook.com", "instagram.com", "linkedin.com", "x.com", "twitter.com", "tiktok.com",
  "reddit.com", "quora.com", "wikipedia.org", "pinterest.", "amazon.", "ebay.", "yelp.", "yell.com",
  "indeed.", "glassdoor.", "gov.", ".gov", "bark.com", "checkatrade.com", "thumbtack.com", "angi.com",
  "upwork.com", "fiverr.com", "ziprecruiter.", "prnewswire.com", "simplyhired.", "jooble.", "dji.com", "apple.com", "tripadvisor.", "trustpilot.com", "medium.com",
];

export function isCompetitorCandidate(domain: string): boolean {
  if (!domain || domain === OUR_DOMAIN || domain.endsWith(`.${OUR_DOMAIN}`)) return false;
  return !NOT_COMPETITORS.some((bad) => domain.includes(bad));
}

const SPAM_WORDS = [
  "casino", "bet", "poker", "slot", "porn", "sex", "escort", "viagra", "pharma", "pill", "loan", "crypto",
  "backlink", "seo", "rank", "traffic", "websiteworth", "website-worth", "worth", "webstat", "siteprice",
  "domainvalue", "linkdir", "urlshort", "shortener", "bookmark", "article-directory", "freeads",
];
const SPAM_TLDS = [".xyz", ".click", ".top", ".shop", ".online", ".site", ".icu", ".cyou", ".buzz", ".loan", ".win", ".bid", ".monster", ".rest", ".lol"];
const SPAM_HOSTS = ["pages.dev", "blogspot.", "wordpress.com", "weebly.com", "wixsite.com", "tumblr.com", "sites.google.com"];

/** True for sites that are not worth a person's time (or would hurt us). */
export function looksLikeSpam(domain: string, spamScore: number | null | undefined): boolean {
  if (!domain || /^\d+\.\d+\.\d+\.\d+$/.test(domain)) return true;
  if ((spamScore ?? 0) > 30) return true;
  if (SPAM_TLDS.some((tld) => domain.endsWith(tld))) return true;
  if (SPAM_HOSTS.some((h) => domain.includes(h))) return true;
  const name = domain.split(".")[0];
  return SPAM_WORDS.some((w) => name.includes(w));
}

const DIRECTORY_HINTS = [
  "directory", "listing", "yellow", "pages", "near-me", "nearme", "local", "cylex", "hotfrog", "freeindex",
  "brownbook", "kompass", "crunchbase", "about.me", "scoot", "thomson", "192.com", "trade", "business",
  "enterprise", "find", "connect", "infobel", "tuugo", "opendi", "misterwhat", "yalwa", "golden", "chamber",
  "manta", "foursquare", "europages", "construction.co.uk", "wlw.de", "11880", "dasoertliche", "gelbeseiten",
  "brabys", "vconnect", "finelib", "truelocal", "startlocal", "hipages", "411.ca",
];
const NEWS_HINTS = [
  "news", "times", "post", "herald", "journal", "magazine", "mag", "daily", "gazette", "tribune", "press",
  "media", "report", "insider", "uasvision", "suas", "dronelife", "dronedj", "dronexl", "dronesdirect",
  "commercialuav", "dronemajor", "dronehub", "unmanned", "geospatial", "blog",
];
const PILOT_HINTS = ["drone", "aerial", "uav", "uas", "sky", "fly", "flight", "heli", "survey", "photo", "film", "video", "air", "vision", "view", "capture", "lens", "studio"];

export function classify(domain: string): ProspectKind {
  if (DIRECTORY_HINTS.some((h) => domain.includes(h))) return "directory";
  if (NEWS_HINTS.some((h) => domain.includes(h))) return "news";
  if (PILOT_HINTS.some((h) => domain.includes(h))) return "pilot_site";
  return "other";
}

const KIND_BONUS: Record<ProspectKind, number> = { pilot_site: 15, directory: 12, news: 10, other: 0 };

/**
 * 0-100. Strength of the site (DataForSEO rank 0-1000), more points when it
 * links to several competitors in the same country, a bonus for the kinds we
 * can act on quickly, less for spam signals.
 */
export function scoreProspect(p: { domainRank: number | null; spamScore: number | null; competitorCount: number; kind: ProspectKind }): number {
  const strength = Math.min(45, Math.round((p.domainRank ?? 0) / 10));
  const overlap = Math.min(30, 15 * Math.max(0, p.competitorCount - 1));
  const raw = 10 + strength + overlap + KIND_BONUS[p.kind] - Math.round((p.spamScore ?? 0) / 2);
  return Math.max(0, Math.min(100, raw));
}

// ---------------------------------------------------------------------------
// Drafts: what to do with each site
// ---------------------------------------------------------------------------

export function draftFor(kind: ProspectKind, domain: string, countryName: string, competitors: string[]): {
  action: string;
  subject: string | null;
  body: string | null;
} {
  const site = SITE.url;
  const rivals = competitors.slice(0, 2).join(" and ");
  switch (kind) {
    case "directory":
      return {
        action: `List Hire a Drone on ${domain} (it lists ${rivals}). Use the details in the directory Launchpad. Skip it if it asks for payment or shows a home address.`,
        subject: null,
        body: null,
      };
    case "news":
      return {
        action: `Send a short story pitch to ${domain}. It has linked to ${rivals}. Find the editor's email on their contact page.`,
        subject: `Story idea: a drone pilot marketplace for ${countryName} with no commission`,
        body:
          `Hi,\n\nYou have covered drone services before (including ${rivals}), so this may be useful for your readers.\n\n` +
          `Hire a Drone (${site}) is a new marketplace where clients in ${countryName} post a drone job once and get up to 3 quotes from licensed, insured pilots. ` +
          `Pilots keep 100% of the job price, and if a client hires nobody within 14 days the pilot gets half their quote credits back.\n\n` +
          `Happy to share numbers from the launch, or to write a short guide for your readers on what a drone survey or roof inspection should cost in ${countryName}.\n\n` +
          `Thanks,\nHire a Drone\n${site}`,
      };
    case "pilot_site":
      return {
        action: `${domain} looks like a drone business that links to ${rivals}. Invite them to join and get a free profile. Only email an address published on their site.`,
        subject: `Free profile and job alerts for ${domain}`,
        body:
          `Hi,\n\nI found ${domain} while looking for drone pilots in ${countryName}. ` +
          `Hire a Drone (${site}) sends local drone jobs to licensed pilots. Joining and having a profile are free, and there is no commission on jobs you win.\n\n` +
          `If you would like a profile, you can join here: ${site}/join\n\n` +
          `If this is not for you, just reply "no" and we will not contact you again.\n\nThanks,\nHire a Drone`,
      };
    default:
      return {
        action: `Look at how ${domain} links to ${rivals} (search: site:${domain} ${competitors[0] ?? ""}). If it is a resource list or article where Hire a Drone fits, ask to be added. Otherwise press Skip.`,
        subject: null,
        body: null,
      };
  }
}

// ---------------------------------------------------------------------------
// Step 1: Google results -> competitors
// ---------------------------------------------------------------------------

interface SerpItem {
  searchQuery?: { countryCode?: string; term?: string };
  organicResults?: { url?: string; position?: number }[];
}

export function pickCompetitors(items: SerpItem[], limit = COMPETITORS_PER_COUNTRY): string[] {
  const score = new Map<string, number>();
  for (const item of items) {
    for (const r of item.organicResults ?? []) {
      const d = rootDomain(r.url ?? "");
      // Directories are queued as listings (serpListings), not studied as competitors.
      if (!isCompetitorCandidate(d) || isListingSite(d)) continue;
      // Higher positions count more; appearing for several searches counts most.
      score.set(d, (score.get(d) ?? 0) + (11 - Math.min(10, r.position ?? 10)));
    }
  }
  return Array.from(score.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([d]) => d);
}

/** Directories and pilot-finder sites seen ranking on page 1 for drone searches. */
const LISTING_HOSTS = [
  "ensun.io", "globhe.com", "uavsphere.com", "sortlist.", "jiji.", "truelancer.com", "hiredronepilot.io",
  "droneeye.ai", "avpay.aero", "arpas.uk", "ukdronedirectory.co.uk", "dronedirectory", "construction.co.uk",
  "constructionlondon.co.uk", "yelp.", "yell.com", "sharegrid.com", "goldenpages.ie", "hipages.com.au",
  "truelocal.com.au", "vconnect.com", "finelib.com", "brabys.com", "gelbeseiten.de", "11880.com", "wlw.de",
];

function isListingSite(domain: string): boolean {
  return LISTING_HOSTS.some((h) => domain.includes(h)) || classify(domain) === "directory";
}

export interface SerpListing {
  domain: string;
  query: string;
  position: number;
}

/**
 * Listing sites that already rank on Google page 1 in this country. Getting
 * Hire a Drone onto them brings a link and a place in those results at once.
 */
export function serpListings(items: SerpItem[]): SerpListing[] {
  const best = new Map<string, SerpListing>();
  for (const item of items) {
    const query = item.searchQuery?.term ?? "";
    for (const r of item.organicResults ?? []) {
      const domain = rootDomain(r.url ?? "");
      if (!domain || domain === OUR_DOMAIN || domain.startsWith("google.") || looksLikeSpam(domain, 0)) continue;
      if (!isListingSite(domain) || domain.includes("linkedin")) continue;
      const position = r.position ?? 10;
      const cur = best.get(domain);
      if (!cur || position < cur.position) best.set(domain, { domain, query, position });
    }
  }
  return Array.from(best.values()).sort((a, b) => a.position - b.position);
}

// ---------------------------------------------------------------------------
// The state machine
// ---------------------------------------------------------------------------

async function loadCountries(supabase: SupabaseClient): Promise<BacklinkCountry[]> {
  const { data, error } = await supabase.from("backlink_countries").select("*").order("sort");
  if (error) throw new Error(error.message);
  return (data ?? []) as BacklinkCountry[];
}

async function activeJob(supabase: SupabaseClient): Promise<BacklinkJob | null> {
  const { data, error } = await supabase
    .from("backlink_jobs")
    .select("*")
    .in("status", ["serp_running", "links_running"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as BacklinkJob | null) ?? null;
}

async function lastJobStart(supabase: SupabaseClient): Promise<number> {
  const { data } = await supabase.from("backlink_jobs").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data ? Date.parse((data as { created_at: string }).created_at) : 0;
}

export interface AdvanceReport {
  step: string;
  job?: string;
  countries?: string[];
  added?: number;
  updated?: number;
  costUsd?: number;
}

/**
 * Pushes the radar one step on. `force` starts a new run even if the last one
 * was under a week ago; `onlyCountry` limits a forced run to one country.
 */
export async function advanceRadar(
  supabase: SupabaseClient,
  opts: { force?: boolean; onlyCountry?: string; waitSecs?: number } = {},
): Promise<AdvanceReport> {
  if (!isApifyConfigured()) return { step: "not_configured" };
  const wait = opts.waitSecs ?? 25;
  let job = await activeJob(supabase);

  if (!job) {
    const due = Date.now() - (await lastJobStart(supabase)) > (RUN_EVERY_DAYS - 0.5) * 86_400_000;
    if (!opts.force && !due) return { step: "idle" };
    job = await startJob(supabase, opts.onlyCountry);
    if (!job) return { step: "no_countries" };
  }

  try {
    if (job.status === "serp_running") {
      const done = await finishSerp(supabase, job, wait);
      if (!done) return { step: "waiting_for_google_results", job: job.id, countries: job.countries };
      job = done;
    }
    if (job.status === "links_running") {
      const result = await finishLinks(supabase, job, wait);
      if (!result) return { step: "waiting_for_backlinks", job: job.id, countries: job.countries };
      return { step: "done", job: job.id, countries: job.countries, ...result };
    }
    return { step: job.status, job: job.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await supabase.from("backlink_jobs").update({ status: "failed", error: message.slice(0, 500) }).eq("id", job.id);
    throw error;
  }
}

async function startJob(supabase: SupabaseClient, onlyCountry?: string): Promise<BacklinkJob | null> {
  const countries = (await loadCountries(supabase)).filter((c) => c.enabled && (!onlyCountry || c.code === onlyCountry));
  // Oldest refreshed first, never-run countries before all others.
  countries.sort((a, b) => (a.last_run_at ? Date.parse(a.last_run_at) : 0) - (b.last_run_at ? Date.parse(b.last_run_at) : 0));
  const pick = countries.slice(0, onlyCountry ? 1 : COUNTRIES_PER_RUN);
  if (pick.length === 0) return null;

  // The free Apify plan runs at most 5 actors at once; we start at most 2 here.
  const serpRuns: ApifyRunRef[] = [];
  for (const c of pick) {
    const run = await startActor(SERP_ACTOR, {
      queries: c.queries.join("\n"),
      countryCode: c.code === "uk" ? "gb" : c.code,
      maxPagesPerQuery: 1,
      saveHtmlToKeyValueStore: false,
    });
    serpRuns.push({ ...run, country: c.code });
  }
  const { data, error } = await supabase
    .from("backlink_jobs")
    .insert({ status: "serp_running", countries: pick.map((c) => c.code), serp_runs: serpRuns, competitors: {} })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as BacklinkJob;
}

async function finishSerp(supabase: SupabaseClient, job: BacklinkJob, wait: number): Promise<BacklinkJob | null> {
  let cost = job.cost_usd ?? 0;
  const competitors: Record<string, string[]> = {};
  const listings: Record<string, SerpListing[]> = {};
  for (const run of job.serp_runs) {
    const state = await runState(run.id, wait);
    if (!FINISHED.has(state.status)) return null;
    cost += state.usd;
    if (state.status !== "SUCCEEDED") throw new Error(`Google search run for ${run.country} ended ${state.status}`);
    const items = await datasetItems<SerpItem>(run.datasetId);
    competitors[run.country ?? ""] = pickCompetitors(items);
    listings[run.country ?? ""] = serpListings(items);
  }
  await saveListings(supabase, listings);

  for (const [country, domains] of Object.entries(competitors)) {
    if (domains.length === 0) continue;
    await supabase.from("backlink_competitors").upsert(
      domains.map((domain, i) => ({ country_code: country, domain, rank_in_country: i + 1, updated_at: new Date().toISOString() })),
      { onConflict: "country_code,domain" },
    );
  }

  const targets = Array.from(new Set([...Object.values(competitors).flat(), OUR_DOMAIN])).slice(0, 5);
  const linksRun = await startActor(LINKS_ACTOR, {
    targets,
    mode: "referring_domains",
    maxRowsPerTarget: ROWS_PER_COMPETITOR,
    excludeSpamAbove: 30,
  });
  const { data, error } = await supabase
    .from("backlink_jobs")
    .update({ status: "links_running", competitors, links_run: linksRun, cost_usd: cost })
    .eq("id", job.id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as BacklinkJob;
}

/** Adds page-1 listing sites to the queue (high score: a link plus a place in the results). */
async function saveListings(supabase: SupabaseClient, listings: Record<string, SerpListing[]>): Promise<void> {
  const countries = await loadCountries(supabase);
  const nameOf = (code: string) => countries.find((c) => c.code === code)?.name ?? code.toUpperCase();
  const now = new Date().toISOString();
  for (const [country, rows] of Object.entries(listings)) {
    if (rows.length === 0) continue;
    const { data: existing } = await supabase
      .from("backlink_prospects")
      .select("domain")
      .eq("country_code", country)
      .in("domain", rows.map((r) => r.domain));
    const known = new Set(((existing ?? []) as { domain: string }[]).map((e) => e.domain));
    const fresh = rows.filter((r) => !known.has(r.domain));
    if (fresh.length === 0) continue;
    const { error } = await supabase.from("backlink_prospects").insert(
      fresh.map((r) => ({
        country_code: country,
        domain: r.domain,
        kind: "directory",
        score: Math.max(55, 85 - r.position * 3),
        competitors: [],
        action: `${r.domain} shows on Google page 1 in ${nameOf(country)} for "${r.query}" (position ${r.position}). Get Hire a Drone listed there, using the Launchpad details. Skip it if it charges or shows a home address.`,
        status: "new",
        first_seen_at: now,
        last_seen_at: now,
      })),
    );
    if (error) throw new Error(error.message);
  }
}

interface LinkRow {
  rowType?: string;
  target?: string;
  referringDomain?: string;
  domainRank?: number;
  spamScore?: number;
}

export interface CandidateRow {
  country: string;
  domain: string;
  kind: ProspectKind;
  score: number;
  domainRank: number | null;
  spamScore: number | null;
  competitors: string[];
}

/** Turns backlink rows into scored candidates per country. Pure, for tests. */
export function buildCandidates(rows: LinkRow[], competitors: Record<string, string[]>, ourDomain = OUR_DOMAIN): CandidateRow[] {
  const linksToUs = new Set(
    rows.filter((r) => r.rowType === "referring_domain" && rootDomain(r.target ?? "") === ourDomain).map((r) => rootDomain(r.referringDomain ?? "")),
  );
  const allCompetitors = new Set(Object.values(competitors).flat());
  const out: CandidateRow[] = [];
  for (const [country, rivals] of Object.entries(competitors)) {
    const byDomain = new Map<string, { rank: number | null; spam: number | null; rivals: Set<string> }>();
    for (const r of rows) {
      if (r.rowType !== "referring_domain") continue;
      const target = rootDomain(r.target ?? "");
      if (!rivals.includes(target)) continue;
      const d = rootDomain(r.referringDomain ?? "");
      if (!d || d === ourDomain || linksToUs.has(d) || allCompetitors.has(d)) continue;
      if (looksLikeSpam(d, r.spamScore)) continue;
      const cur = byDomain.get(d) ?? { rank: null, spam: null, rivals: new Set<string>() };
      cur.rank = Math.max(cur.rank ?? 0, r.domainRank ?? 0);
      cur.spam = Math.max(cur.spam ?? 0, r.spamScore ?? 0);
      cur.rivals.add(target);
      byDomain.set(d, cur);
    }
    for (const [domain, v] of Array.from(byDomain.entries())) {
      const kind = classify(domain);
      out.push({
        country,
        domain,
        kind,
        domainRank: v.rank,
        spamScore: v.spam,
        competitors: Array.from(v.rivals),
        score: scoreProspect({ domainRank: v.rank, spamScore: v.spam, competitorCount: v.rivals.size, kind }),
      });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

async function finishLinks(
  supabase: SupabaseClient,
  job: BacklinkJob,
  wait: number,
): Promise<{ added: number; updated: number; costUsd: number } | null> {
  if (!job.links_run) throw new Error("Backlink run is missing.");
  const state = await runState(job.links_run.id, wait);
  if (!FINISHED.has(state.status)) return null;
  const cost = (job.cost_usd ?? 0) + state.usd;
  if (state.status !== "SUCCEEDED") throw new Error(`Backlink run ended ${state.status}`);

  const rows = await datasetItems<LinkRow>(job.links_run.datasetId);
  const candidates = buildCandidates(rows, job.competitors);
  const countries = await loadCountries(supabase);
  const nameOf = (code: string) => countries.find((c) => c.code === code)?.name ?? code.toUpperCase();

  // Keep a person's status and notes; refresh numbers and drafts.
  const { data: existing } = await supabase
    .from("backlink_prospects")
    .select("country_code,domain")
    .in("country_code", job.countries);
  const known = new Set(((existing ?? []) as { country_code: string; domain: string }[]).map((e) => `${e.country_code}|${e.domain}`));

  const now = new Date().toISOString();
  const fresh = candidates.filter((c) => !known.has(`${c.country}|${c.domain}`));
  const seen = candidates.filter((c) => known.has(`${c.country}|${c.domain}`));

  if (fresh.length) {
    const { error } = await supabase.from("backlink_prospects").insert(
      fresh.map((c) => {
        const d = draftFor(c.kind, c.domain, nameOf(c.country), c.competitors);
        return {
          country_code: c.country,
          domain: c.domain,
          kind: c.kind,
          score: c.score,
          domain_rank: c.domainRank,
          spam_score: c.spamScore,
          competitors: c.competitors,
          action: d.action,
          draft_subject: d.subject,
          draft_body: d.body,
          status: "new",
          first_seen_at: now,
          last_seen_at: now,
        };
      }),
    );
    if (error) throw new Error(error.message);
  }
  for (const c of seen) {
    await supabase
      .from("backlink_prospects")
      .update({ score: c.score, domain_rank: c.domainRank, spam_score: c.spamScore, competitors: c.competitors, last_seen_at: now })
      .eq("country_code", c.country)
      .eq("domain", c.domain);
  }

  await supabase.from("backlink_countries").update({ last_run_at: now }).in("code", job.countries);
  await supabase
    .from("backlink_jobs")
    .update({ status: "done", cost_usd: Math.round(cost * 1000) / 1000, finished_at: now, added: fresh.length })
    .eq("id", job.id);
  return { added: fresh.length, updated: seen.length, costUsd: cost };
}
