import { SITE } from "@/config/site";
import { MARKETS, type MarketCode } from "@/config/markets";

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface GeocodeResult extends GeoPoint {
  label: string;
  source: "postcodes.io" | "nominatim" | "city-fallback";
}

const USER_AGENT = `HireADrone/1.0 (+${SITE.url})`;
const REQUEST_TIMEOUT_MS = 7000;

export async function fetchJson(url: string): Promise<unknown | null> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

function isFiniteCoord(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

const UK_POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/i;
const UK_OUTCODE = /^\s*([A-Z]{1,2}\d[A-Z\d]?)\s*$/i;

interface PostcodesIoResponse {
  status?: number;
  result?: {
    postcode?: string;
    outcode?: string;
    latitude?: number | null;
    longitude?: number | null;
    admin_district?: string | string[] | null;
  } | null;
}

const UK_FULL_POSTCODE_ONLY = /^\s*([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\s*$/i;

/**
 * Whether a full UK postcode really exists: true, false, or null when
 * postcodes.io could not be reached (then nobody is blocked).
 */
export async function ukPostcodeExists(postcode: string): Promise<boolean | null> {
  const compact = postcode.replace(/\s+/g, "").toUpperCase();
  const data = (await fetchJson(`https://api.postcodes.io/postcodes/${encodeURIComponent(compact)}/validate`)) as
    | { result?: unknown }
    | null;
  return typeof data?.result === "boolean" ? data.result : null;
}

/** UK postcode lookup through postcodes.io. Accepts full postcodes and outcodes. */
async function geocodeUkPostcode(query: string): Promise<GeocodeResult | null> {
  const full = query.match(UK_POSTCODE);
  const outcode = query.match(UK_OUTCODE);

  const attempts: string[] = [];
  if (full) {
    attempts.push(
      `https://api.postcodes.io/postcodes/${encodeURIComponent(`${full[1]}${full[2]}`.toUpperCase())}`,
    );
  } else if (outcode) {
    attempts.push(`https://api.postcodes.io/outcodes/${encodeURIComponent(outcode[1].toUpperCase())}`);
  } else {
    attempts.push(`https://api.postcodes.io/postcodes/${encodeURIComponent(query.trim())}`);
  }

  for (const url of attempts) {
    const data = (await fetchJson(url)) as PostcodesIoResponse | null;
    const result = data?.result;
    if (result && isFiniteCoord(result.latitude, result.longitude)) {
      const district = Array.isArray(result.admin_district)
        ? result.admin_district[0]
        : result.admin_district;
      const code = result.postcode ?? result.outcode ?? query.trim().toUpperCase();
      return {
        latitude: result.latitude as number,
        longitude: result.longitude as number,
        label: district ? `${code}, ${district}` : code,
        source: "postcodes.io",
      };
    }
  }
  return null;
}

interface NominatimItem {
  lat?: string;
  lon?: string;
  display_name?: string;
}

/** OpenStreetMap Nominatim search, restricted to one country. */
async function geocodeNominatim(query: string, isoCode: string): Promise<GeocodeResult | null> {
  const url =
    "https://nominatim.openstreetmap.org/search?format=json&limit=1" +
    `&q=${encodeURIComponent(query)}&countrycodes=${encodeURIComponent(isoCode)}`;
  const data = await fetchJson(url);
  if (!Array.isArray(data) || data.length === 0) return null;
  const item = data[0] as NominatimItem;
  const latitude = Number(item.lat);
  const longitude = Number(item.lon);
  if (!isFiniteCoord(latitude, longitude)) return null;
  return {
    latitude,
    longitude,
    label: item.display_name ?? query,
    source: "nominatim",
  };
}

/** Best-effort lookup for a country outside the launch markets (ISO alpha-2 code). */
export async function geocodeAnywhere(query: string, isoCode: string): Promise<GeocodeResult | null> {
  const q = query.trim();
  if (!q) return null;
  return geocodeNominatim(q, isoCode);
}

/** Last resort: coordinates of a configured city whose name appears in the query. */
function geocodeFromKnownCity(query: string, countryCode: MarketCode): GeocodeResult | null {
  const haystack = query.toLowerCase();
  const match = MARKETS[countryCode].cities.find((c) => haystack.includes(c.name.toLowerCase()));
  if (!match) return null;
  return {
    latitude: match.latitude,
    longitude: match.longitude,
    label: `${match.name}, ${MARKETS[countryCode].name}`,
    source: "city-fallback",
  };
}

/**
 * Geocode a postcode, city or address inside one market.
 *  - UK: postcodes.io first, then OpenStreetMap Nominatim.
 *  - All other markets: OpenStreetMap Nominatim.
 * Extra queries are tried in order (for example "postcode, city" then "city").
 */
export async function geocode(
  countryCode: MarketCode,
  query: string,
  fallbackQueries: string[] = [],
): Promise<GeocodeResult | null> {
  const market = MARKETS[countryCode];
  const queries = [query, ...fallbackQueries]
    .map((q) => q.trim())
    .filter((q, index, all) => q.length > 0 && all.indexOf(q) === index);

  if (countryCode === "uk") {
    // A made-up postcode (for example "QQ9 9QQ") must not be matched to some other place by a fuzzy search.
    if (UK_FULL_POSTCODE_ONLY.test(query) && (await ukPostcodeExists(query)) === false) return null;
    for (const q of queries) {
      const hit = await geocodeUkPostcode(q);
      if (hit) return hit;
    }
  }

  for (const q of queries) {
    const hit = await geocodeNominatim(q, market.isoCode);
    if (hit) return hit;
  }

  for (const q of queries) {
    const hit = geocodeFromKnownCity(q, countryCode);
    if (hit) return hit;
  }

  return null;
}

const EARTH_RADIUS_KM = 6371.0088;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance between two points in kilometres (Haversine formula). */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface WithDistance<T> {
  item: T;
  distanceKm: number;
}

export interface MatchResult<T> {
  matches: WithDistance<T>[];
  /** True when nobody covered the location and the nearest pilots were used instead. */
  usedFallback: boolean;
}

interface Matchable extends GeoPoint {
  travel_radius_km: number | null;
  is_pro?: boolean | null;
  specialties?: string[] | null;
}

export const DEFAULT_TRAVEL_RADIUS_KM = 50;
export const FALLBACK_NEAREST_COUNT = 5;
export const MAX_MATCHES = 25;

/**
 * Radius matching. A pilot matches when the job is inside their travel radius.
 * If nobody covers the job, the nearest pilots in the country are returned so
 * no lead ever dead-ends.
 */
/** A custom job is shared with this many pilots in range, whatever they specialise in. */
export const CUSTOM_JOB_MATCHES = 40;

export function matchPilots<T extends Matchable>(
  origin: GeoPoint,
  pilots: T[],
  serviceSlug?: string,
  /** How many pilots to return. Custom jobs go to the wider network. */
  limit: number = MAX_MATCHES,
): MatchResult<T> {
  const withDistance: WithDistance<T>[] = pilots
    .filter((p) => isFiniteCoord(p.latitude, p.longitude))
    .map((p) => ({ item: p, distanceKm: haversineKm(origin, p) }));

  const inRadius = withDistance.filter(
    ({ item, distanceKm }) => distanceKm <= (item.travel_radius_km ?? DEFAULT_TRAVEL_RADIUS_KM),
  );

  if (inRadius.length === 0) {
    const nearest = [...withDistance]
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, FALLBACK_NEAREST_COUNT);
    return { matches: nearest, usedFallback: nearest.length > 0 };
  }

  const rank = (entry: WithDistance<T>): number => {
    const pro = entry.item.is_pro ? 0 : 1;
    const specialist =
      serviceSlug && entry.item.specialties?.includes(serviceSlug) ? 0 : 1;
    return pro * 2 + specialist;
  };

  const sorted = [...inRadius].sort(
    (a, b) => rank(a) - rank(b) || a.distanceKm - b.distanceKm,
  );
  return { matches: sorted.slice(0, limit), usedFallback: false };
}

/**
 * Rough boxes around each launch market, with a little margin. A map point the
 * browser sends for a job must fall inside its market's box, or it is ignored
 * and the typed address is looked up instead (F31).
 */
const MARKET_BOUNDS: Record<string, [number, number, number, number]> = {
  // [min lat, max lat, min lng, max lng]
  uk: [49.5, 61.2, -9.0, 2.1],
  ie: [51.1, 55.7, -11.0, -5.6],
  de: [46.9, 55.4, 5.5, 15.4],
  ca: [41.3, 83.5, -141.5, -52.3],
  au: [-44.0, -10.3, 112.6, 154.0],
  ae: [22.3, 26.4, 51.2, 56.7],
  za: [-35.2, -21.8, 16.1, 33.2],
  ng: [3.9, 14.2, 2.3, 15.0],
};

export function pointInMarket(marketCode: string, point: { latitude: number; longitude: number }): boolean {
  const box = MARKET_BOUNDS[marketCode];
  if (!box) return true;
  const [minLat, maxLat, minLng, maxLng] = box;
  return point.latitude >= minLat && point.latitude <= maxLat && point.longitude >= minLng && point.longitude <= maxLng;
}
