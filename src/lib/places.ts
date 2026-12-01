import { fetchJson, ukPostcodeExists } from "@/lib/geo";

/** An address the quote form can offer while the visitor types. */
export interface PlaceSuggestion {
  label: string;
  /** Missing for a part-typed UK postcode, which is completed first. */
  latitude?: number;
  longitude?: number;
  /** ISO alpha-2 country code, lower case, when known. */
  countryCode?: string;
}

// Photon is OpenStreetMap search built for search-as-you-type.
const PHOTON_URL = (process.env.PLACES_API_URL ?? "https://photon.komoot.io").replace(/\/$/, "");
const POSTCODES_URL = (process.env.POSTCODES_API_URL ?? "https://api.postcodes.io").replace(/\/$/, "");

const UK_FULL_POSTCODE = /^\s*([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\s*$/i;
/** An outcode with at most a started incode, e.g. "EN2", "EN2 6" or "EN2 6E". */
const UK_PART_POSTCODE = /^\s*[A-Z]{1,2}\d[A-Z\d]?\s*(\d[A-Z]?)?\s*$/i;

interface PhotonFeature {
  properties?: {
    name?: string;
    housenumber?: string;
    street?: string;
    postcode?: string;
    locality?: string;
    district?: string;
    city?: string;
    county?: string;
    state?: string;
    countrycode?: string;
    osm_key?: string;
    osm_value?: string;
    type?: string;
  };
  geometry?: { coordinates?: [number, number] };
}

function features(data: unknown): PhotonFeature[] {
  const list = (data as { features?: unknown } | null)?.features;
  return Array.isArray(list) ? (list as PhotonFeature[]) : [];
}

function coords(feature: PhotonFeature): { latitude: number; longitude: number } | null {
  const pair = feature.geometry?.coordinates;
  if (!Array.isArray(pair)) return null;
  const [longitude, latitude] = pair;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

/** One readable line: "10 Downing Street, London SW1A 2AA". */
function labelOf(feature: PhotonFeature): string {
  const p = feature.properties ?? {};
  const parts: string[] = [];
  const isPostcode = p.osm_value === "postcode";
  const streetLine = p.street ? (p.housenumber ? `${p.housenumber} ${p.street}` : p.street) : "";
  if (p.name && !isPostcode && p.name !== p.street && p.name !== streetLine) parts.push(p.name);
  if (streetLine) parts.push(streetLine);
  if (isPostcode && p.name) parts.push(p.name);
  if (isPostcode && p.district) parts.push(p.district);
  const place = p.city ?? p.locality ?? p.district ?? p.county;
  if (place && !parts.includes(place)) parts.push(place);
  if (parts.length < 2) {
    const region = p.county ?? p.state;
    if (region && !parts.includes(region)) parts.push(region);
  }
  let label = parts.join(", ");
  if (p.postcode && !isPostcode && !label.includes(p.postcode)) label = `${label} ${p.postcode}`;
  return label.trim();
}

function toSuggestion(feature: PhotonFeature): PlaceSuggestion | null {
  const point = coords(feature);
  const label = labelOf(feature);
  if (!point || !label) return null;
  return { label, ...point, countryCode: feature.properties?.countrycode?.toLowerCase() };
}

function unique(list: PlaceSuggestion[], limit: number): PlaceSuggestion[] {
  const seen = new Set<string>();
  const out: PlaceSuggestion[] = [];
  for (const item of list) {
    const key = item.label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Streets that share a full UK postcode, then the postcode on its own.
 * Null when the postcode does not exist, so nothing is suggested for it.
 */
async function ukPostcodeStreets(outcode: string, incode: string): Promise<PlaceSuggestion[] | null> {
  const postcode = `${outcode} ${incode}`.toUpperCase();
  const compact = postcode.replace(" ", "");
  const [found, exists] = await Promise.all([
    fetchJson(`${PHOTON_URL}/api/?q=${encodeURIComponent(postcode)}&limit=3&lang=en&countrycode=GB`).then(features),
    ukPostcodeExists(postcode),
  ]);
  if (exists === false) return null;
  // Only trust a search hit that is this exact postcode; a fuzzy match can be miles away.
  const hit = found.find(
    (f) => f.properties?.osm_value === "postcode" && (f.properties?.name ?? "").replace(/\s+/g, "").toUpperCase() === compact,
  );
  let point = hit ? coords(hit) : null;
  let area = hit?.properties?.city ?? hit?.properties?.district ?? "";
  if (!point) {
    const data = (await fetchJson(
      `${POSTCODES_URL}/postcodes/${encodeURIComponent(postcode.replace(" ", ""))}`,
    )) as { result?: { latitude?: number; longitude?: number; admin_district?: string } | null } | null;
    const r = data?.result;
    if (r && typeof r.latitude === "number" && typeof r.longitude === "number") {
      point = { latitude: r.latitude, longitude: r.longitude };
      area = r.admin_district ?? "";
    }
  }
  if (!point) return [];

  const nearby = features(
    await fetchJson(
      `${PHOTON_URL}/reverse?lat=${point.latitude}&lon=${point.longitude}&limit=12&radius=0.4&lang=en`,
    ),
  );
  const streets: PlaceSuggestion[] = [];
  for (const f of nearby) {
    const p = f.properties ?? {};
    if ((p.postcode ?? "").toUpperCase() !== postcode) continue;
    const street = p.street ?? (p.type === "street" ? p.name : undefined);
    if (!street) continue;
    const town = p.city ?? p.district ?? area;
    streets.push({ label: `${street}, ${town ? `${town} ` : ""}${postcode}`, ...point, countryCode: "gb" });
  }
  const own: PlaceSuggestion = {
    label: area ? `${postcode}, ${area}` : postcode,
    ...point,
    countryCode: "gb",
  };
  return unique([...streets, own], 6);
}

/**
 * When the visitor typed a postcode ("75008 Paris"), the postcode area and
 * towns come before museums and shops that happen to share it (Manus 30).
 */
function rankForQuery(list: PhotonFeature[], q: string): PhotonFeature[] {
  const code = q.match(/\b[0-9]{4,6}\b|\b[A-Z]\d[A-Z] ?\d[A-Z]\d\b/i)?.[0]?.replace(/\s/g, "").toUpperCase();
  if (!code) return list;
  const score = (f: PhotonFeature) => {
    const p = f.properties ?? {};
    if (p.osm_value === "postcode") return 0;
    if (p.osm_key === "place" || p.osm_key === "boundary" || ["city", "district", "locality"].includes(p.type ?? "")) return 1;
    return 2;
  };
  return list.map((f, i) => ({ f, i })).sort((a, b) => score(a.f) - score(b.f) || a.i - b.i).map((x) => x.f);
}

/** Address suggestions for what has been typed so far, inside one country. */
export async function suggestPlaces(isoCode: string, query: string): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  const iso = isoCode.toLowerCase();
  if (q.length < 3) return [];

  if (iso === "gb") {
    const full = q.match(UK_FULL_POSTCODE);
    if (full) {
      const streets = await ukPostcodeStreets(full[1], full[2]);
      if (streets === null) return [];
      if (streets.length > 0) return streets;
    } else if (UK_PART_POSTCODE.test(q)) {
      const data = (await fetchJson(
        `${POSTCODES_URL}/postcodes/${encodeURIComponent(q)}/autocomplete`,
      )) as { result?: string[] | null } | null;
      const codes = Array.isArray(data?.result) ? data.result : [];
      if (codes.length > 0) return codes.slice(0, 6).map((code) => ({ label: code, countryCode: "gb" }));
    }
  }

  const data = await fetchJson(
    `${PHOTON_URL}/api/?q=${encodeURIComponent(q)}&limit=10&lang=en&countrycode=${iso.toUpperCase()}`,
  );
  const list = rankForQuery(features(data), q)
    .filter((f) => (f.properties?.countrycode ?? iso).toLowerCase() === iso)
    .map(toSuggestion)
    .filter((s): s is PlaceSuggestion => s !== null);
  return unique(list, 6);
}

/** The address nearest to a point, for "use my current location". */
export async function reversePlace(latitude: number, longitude: number): Promise<PlaceSuggestion | null> {
  const data = await fetchJson(`${PHOTON_URL}/reverse?lat=${latitude}&lon=${longitude}&limit=1&lang=en`);
  const first = features(data)[0];
  if (!first) return null;
  const p = first.properties ?? {};
  const label = labelOf(first);
  if (!label) return null;
  // Keep the visitor's own position, not the centre of the nearest building.
  return { label, latitude, longitude, countryCode: p.countrycode?.toLowerCase() };
}
