import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEMAND_BRIEF_DAYS,
  DEMAND_RADAR_DAYS,
  GEOCODE_PER_RUN,
  HOTSPOT_RADIUS_KM,
  NEAR_HOTSPOT_KM,
  WEIGHT_BRIEF,
  WEIGHT_BRIEF_UNMATCHED,
  WEIGHT_RADAR,
} from "@/config/demand";
import { MARKET_LIST, type MarketCode } from "@/config/markets";
import { RADAR_MIN_CONFIDENCE } from "@/config/radar";
import { isTestName } from "@/config/test-data";
import { DEFAULT_TRAVEL_RADIUS_KM, geocodeAnywhere, haversineKm, type GeoPoint } from "@/lib/geo";
import { jobArea } from "@/lib/job-rescue";
import { OUTREACH_RULES, type Prospect } from "@/lib/outreach";

/**
 * The demand map: where people are asking for drone work, and whether we have
 * pilots there. It joins two kinds of signal:
 *
 *   - real job briefs posted on the site (strongest, extra weight when no
 *     pilot was in range), and
 *   - Job Radar finds: public posts asking for a drone pilot, with the town
 *     the reply writer read from the post.
 *
 * Nearby signals become one hotspot. A hotspot's "need" is its demand divided
 * by the pilots who already cover it, so the first places to recruit are the
 * ones where jobs are appearing and nobody can take them.
 *
 * The Worker AI uses it every morning to (1) search for drone businesses near
 * the top uncovered hotspots and (2) email drafts near hotspots before the
 * rest. The legal check per country is never changed by any of this.
 */

export type SignalKind = "brief" | "radar";

export interface DemandSignal {
  kind: SignalKind;
  /** ISO 3166-1 alpha-2, lower case ("gb", "us", "ca"...). */
  isoCode: string;
  market: MarketCode | null;
  place: string;
  latitude: number;
  longitude: number;
  weight: number;
  at: string;
}

export interface Hotspot {
  key: string;
  label: string;
  isoCode: string;
  market: MarketCode | null;
  latitude: number;
  longitude: number;
  score: number;
  briefs: number;
  radar: number;
  pilotsInRange: number;
  /** Unclaimed draft profiles near it (known place only). */
  draftsNear: number;
  /** Demand divided by (1 + pilots in range). */
  need: number;
  /** True when we may cold email businesses in this country (OUTREACH_RULES). */
  emailable: boolean;
  lastSignalAt: string;
}

export interface DemandMap {
  at: string;
  hotspots: Hotspot[];
  /** Signals whose place could not be found on the map yet. */
  unplaced: number;
  notes: string[];
}

const DAY = 86_400_000;

const ISO_TO_MARKET: Record<string, MarketCode> = Object.fromEntries(MARKET_LIST.map((m) => [m.isoCode, m.code]));

/** "gb" and "uk" both mean the UK market; any other code is kept as an ISO code. */
export function marketFromCode(code: string | null | undefined): { isoCode: string; market: MarketCode | null } | null {
  const c = (code ?? "").trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(c)) return null;
  if (c === "uk") return { isoCode: "gb", market: "uk" };
  const market = ISO_TO_MARKET[c] ?? (MARKET_LIST.some((m) => m.code === c) ? (c as MarketCode) : null);
  const isoCode = market ? MARKET_LIST.find((m) => m.code === market)!.isoCode : c;
  return { isoCode, market };
}

/** Town from a Radar location like "Calgary, CA" (null when only a country is known). */
export function radarPlace(location: string | null | undefined): string | null {
  const parts = (location ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const place = parts.slice(0, -1).join(", ");
  return place.length >= 2 ? place.slice(0, 80) : null;
}

/** Older signals count less: full weight today, a quarter at the end of the window. */
export function ageFactor(at: string, windowDays: number, now = Date.now()): number {
  const age = Math.max(0, (now - Date.parse(at)) / DAY);
  return Math.max(0.25, 1 - (0.75 * age) / windowDays);
}

/** "City of Leicester" -> "Leicester", so searches and labels use the plain town name. */
export function plainArea(area: string): string {
  return area.replace(/^(the\s+)?(city|county|borough|town|municipality|district)\s+of\s+/i, "").trim() || area;
}

export function geoKey(isoCode: string, place: string): string {
  return `${isoCode}|${place.trim().toLowerCase()}`;
}

// -----------------------------------------------------------------------------
// Place lookups, cached in outreach_state so a town is looked up only once.
// -----------------------------------------------------------------------------

const CACHE_KEY = "demand_geocache";

export type GeoCache = Map<string, [number, number] | null>;

export async function loadGeoCache(supabase: SupabaseClient): Promise<GeoCache> {
  const { data } = await supabase.from("outreach_state").select("value").eq("key", CACHE_KEY).maybeSingle();
  try {
    const parsed = JSON.parse((data?.value as string | undefined) ?? "{}") as Record<string, [number, number] | 0>;
    return new Map(Object.entries(parsed).map(([k, v]) => [k, v === 0 ? null : v]));
  } catch {
    return new Map();
  }
}

export async function saveGeoCache(supabase: SupabaseClient, cache: GeoCache): Promise<void> {
  const out: Record<string, [number, number] | 0> = {};
  for (const [k, v] of cache) out[k] = v ?? 0;
  await supabase.from("outreach_state").upsert({ key: CACHE_KEY, value: JSON.stringify(out) }, { onConflict: "key" });
}

/** Looks places up (at most `budget`, one a second) and stores them in the cache. */
export async function fillGeoCache(
  cache: GeoCache,
  wanted: { isoCode: string; place: string }[],
  budget = GEOCODE_PER_RUN,
  deadline = Date.now() + 30_000,
  lookup: (q: string, iso: string) => Promise<GeoPoint | null> = geocodeAnywhere,
  pauseMs = 1100,
): Promise<number> {
  let looked = 0;
  const seen = new Set<string>();
  for (const w of wanted) {
    const key = geoKey(w.isoCode, w.place);
    if (cache.has(key) || seen.has(key)) continue;
    seen.add(key);
    if (looked >= budget || Date.now() > deadline) break;
    if (looked > 0 && pauseMs > 0) await new Promise((r) => setTimeout(r, pauseMs));
    looked++;
    const hit = await lookup(w.place, w.isoCode).catch(() => null);
    cache.set(key, hit ? [hit.latitude, hit.longitude] : null);
  }
  return looked;
}

export function pointFor(cache: GeoCache, isoCode: string, place: string | null | undefined): GeoPoint | null {
  if (!place) return null;
  const hit = cache.get(geoKey(isoCode, place));
  return hit ? { latitude: hit[0], longitude: hit[1] } : null;
}

// -----------------------------------------------------------------------------
// Pure parts (tested in track-record): clustering and ranking.
// -----------------------------------------------------------------------------

export interface PilotPoint extends GeoPoint {
  travel_radius_km: number | null;
}

export function buildHotspots(
  signals: DemandSignal[],
  pilots: PilotPoint[],
  drafts: (GeoPoint & { isoCode: string })[],
): Hotspot[] {
  const sorted = [...signals].sort((a, b) => b.weight - a.weight);
  const groups: { center: GeoPoint; signals: DemandSignal[] }[] = [];
  for (const s of sorted) {
    const group = groups.find(
      (g) => g.signals[0].isoCode === s.isoCode && haversineKm(g.center, s) <= HOTSPOT_RADIUS_KM,
    );
    if (group) group.signals.push(s);
    else groups.push({ center: { latitude: s.latitude, longitude: s.longitude }, signals: [s] });
  }
  return groups
    .map((g) => {
      const first = g.signals[0];
      const score = g.signals.reduce((sum, s) => sum + s.weight, 0);
      const pilotsInRange = pilots.filter(
        (p) => haversineKm(g.center, p) <= (p.travel_radius_km ?? DEFAULT_TRAVEL_RADIUS_KM),
      ).length;
      const draftsNear = drafts.filter((d) => d.isoCode === first.isoCode && haversineKm(g.center, d) <= NEAR_HOTSPOT_KM).length;
      const rule = first.market ? OUTREACH_RULES[first.market] : null;
      return {
        key: `${first.isoCode}:${g.center.latitude.toFixed(2)},${g.center.longitude.toFixed(2)}`,
        label: first.place,
        isoCode: first.isoCode,
        market: first.market,
        latitude: g.center.latitude,
        longitude: g.center.longitude,
        score: Math.round(score * 100) / 100,
        briefs: g.signals.filter((s) => s.kind === "brief").length,
        radar: g.signals.filter((s) => s.kind === "radar").length,
        pilotsInRange,
        draftsNear,
        need: Math.round((score / (1 + pilotsInRange)) * 100) / 100,
        emailable: Boolean(rule?.open),
        lastSignalAt: g.signals.map((s) => s.at).sort().pop() ?? first.at,
      } satisfies Hotspot;
    })
    .sort((a, b) => b.need - a.need || b.score - a.score);
}

/** How strongly a draft sits in live demand: the best nearby hotspot's need, less with distance. */
export function demandScore(point: GeoPoint | null, isoCode: string, hotspots: Hotspot[]): number {
  if (!point) return 0;
  let best = 0;
  for (const h of hotspots) {
    if (h.isoCode !== isoCode) continue;
    const d = haversineKm(point, h);
    if (d > NEAR_HOTSPOT_KM) continue;
    best = Math.max(best, h.need * (1 - (0.5 * d) / NEAR_HOTSPOT_KM));
  }
  return Math.round(best * 100) / 100;
}

/** Drafts near uncovered demand first; the rest keep their first-in, first-out order. */
export function rankByDemand<T extends { created_at: string }>(items: T[], score: (item: T) => number): T[] {
  return items
    .map((item, index) => ({ item, index, s: score(item) }))
    .sort((a, b) => b.s - a.s || a.index - b.index)
    .map((x) => x.item);
}

// -----------------------------------------------------------------------------
// Building the map from the database.
// -----------------------------------------------------------------------------

interface BriefRow {
  id: string;
  created_at: string;
  country_code: string;
  client_name: string;
  client_email: string | null;
  job_location_query: string;
  latitude: number | null;
  longitude: number | null;
  matched_pilot_ids: string[] | null;
}

interface RadarRow {
  found_at: string;
  posted_at: string | null;
  location: string | null;
  country_code: string | null;
  confidence: number;
  status: string;
}

/** The owner's own test jobs are not demand. */
function isOwnerTest(brief: BriefRow): boolean {
  const owner = (process.env.ADMIN_NOTIFY_EMAIL ?? "").trim().toLowerCase();
  return isTestName(brief.client_name) || Boolean(owner && brief.client_email?.trim().toLowerCase() === owner);
}

export function prospectIso(p: Pick<Prospect, "country_code">): string {
  return marketFromCode(p.country_code ?? "")?.isoCode ?? p.country_code ?? "";
}

export function prospectPlace(p: Pick<Prospect, "city" | "region">): string | null {
  return p.city?.trim() || p.region?.trim() || null;
}

/**
 * Reads briefs, Radar finds, pilots and drafts, looks up new place names (a
 * few per run) and returns the hotspots. Saves the place cache and the map.
 */
export async function buildDemandMap(
  supabase: SupabaseClient,
  options: { geocodeBudget?: number; deadline?: number } = {},
): Promise<DemandMap> {
  const now = Date.now();
  const notes: string[] = [];
  const [briefs, radar, pilots, drafts, cache] = await Promise.all([
    supabase
      .from("job_briefs")
      .select("id, created_at, country_code, client_name, client_email, job_location_query, latitude, longitude, matched_pilot_ids")
      .gte("created_at", new Date(now - DEMAND_BRIEF_DAYS * DAY).toISOString())
      .limit(2000),
    supabase
      .from("radar_leads")
      .select("found_at, posted_at, location, country_code, confidence, status")
      .gte("found_at", new Date(now - DEMAND_RADAR_DAYS * DAY).toISOString())
      .neq("status", "skipped")
      .gte("confidence", RADAR_MIN_CONFIDENCE)
      .limit(2000),
    supabase.from("pilots").select("business_name, latitude, longitude, travel_radius_km").limit(5000),
    supabase.from("prospects").select("country_code, city, region, status").neq("status", "claimed").eq("outreach_hold", false).limit(5000),
    loadGeoCache(supabase),
  ]);
  if (briefs.error) notes.push(`Job briefs: ${briefs.error.message}`);
  if (radar.error) notes.push(`Radar finds: ${radar.error.message}`);

  const signals: DemandSignal[] = [];
  const wanted: { isoCode: string; place: string }[] = [];
  const radarRows = (radar.data ?? []) as RadarRow[];
  const draftRows = (drafts.data ?? []) as Pick<Prospect, "country_code" | "city" | "region">[];

  // Places to look up: Radar towns first (they have no coordinates), then drafts.
  for (const r of radarRows) {
    const m = marketFromCode(r.country_code);
    const place = radarPlace(r.location);
    if (m && place) wanted.push({ isoCode: m.isoCode, place });
  }
  for (const d of draftRows) {
    const place = prospectPlace(d);
    if (place) wanted.push({ isoCode: prospectIso(d), place });
  }
  const looked = await fillGeoCache(cache, wanted, options.geocodeBudget ?? GEOCODE_PER_RUN, options.deadline);
  if (looked) await saveGeoCache(supabase, cache).catch(() => undefined);

  let unplaced = 0;
  for (const b of (briefs.data ?? []) as BriefRow[]) {
    if (isOwnerTest(b)) continue;
    const m = marketFromCode(b.country_code);
    if (!m || b.latitude === null || b.longitude === null) {
      unplaced++;
      continue;
    }
    const unmatched = !b.matched_pilot_ids || b.matched_pilot_ids.length === 0;
    signals.push({
      kind: "brief",
      isoCode: m.isoCode,
      market: m.market,
      place: plainArea(jobArea(b)),
      latitude: b.latitude,
      longitude: b.longitude,
      weight: (WEIGHT_BRIEF + (unmatched ? WEIGHT_BRIEF_UNMATCHED : 0)) * ageFactor(b.created_at, DEMAND_BRIEF_DAYS, now),
      at: b.created_at,
    });
  }
  for (const r of radarRows) {
    const m = marketFromCode(r.country_code);
    const place = radarPlace(r.location);
    const point = m ? pointFor(cache, m.isoCode, place) : null;
    if (!m || !place || !point) {
      unplaced++;
      continue;
    }
    const at = r.posted_at ?? r.found_at;
    signals.push({
      kind: "radar",
      isoCode: m.isoCode,
      market: m.market,
      place,
      ...point,
      weight: WEIGHT_RADAR * (r.confidence / 100) * ageFactor(at, DEMAND_RADAR_DAYS, now),
      at,
    });
  }

  const pilotPoints = ((pilots.data ?? []) as (PilotPoint & { business_name: string })[]).filter(
    (p) => !isTestName(p.business_name),
  );
  const draftPoints = draftRows
    .map((d) => {
      const iso = prospectIso(d);
      const point = pointFor(cache, iso, prospectPlace(d));
      return point ? { ...point, isoCode: iso } : null;
    })
    .filter((d): d is GeoPoint & { isoCode: string } => d !== null);

  const map: DemandMap = {
    at: new Date(now).toISOString(),
    hotspots: buildHotspots(signals, pilotPoints, draftPoints),
    unplaced,
    notes,
  };
  await supabase
    .from("outreach_state")
    .upsert({ key: "demand_map", value: JSON.stringify(map) }, { onConflict: "key" })
    .then(() => undefined, () => undefined);
  return map;
}

/** The last saved map (for the admin page), or null. */
export async function lastDemandMap(supabase: SupabaseClient): Promise<DemandMap | null> {
  const { data } = await supabase.from("outreach_state").select("value").eq("key", "demand_map").maybeSingle();
  try {
    return data?.value ? (JSON.parse(data.value as string) as DemandMap) : null;
  } catch {
    return null;
  }
}
