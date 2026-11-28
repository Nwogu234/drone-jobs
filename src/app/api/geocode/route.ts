import { NextResponse } from "next/server";
import { getOtherCountry } from "@/config/countries";
import { getMarket } from "@/config/markets";
import { geocode, geocodeAnywhere, type GeocodeResult } from "@/lib/geo";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Recent lookups, so re-checking the same site does not hit the map services again. */
const cache = new Map<string, { at: number; point: GeocodeResult | null }>();
const CACHE_MS = 10 * 60 * 1000;
/** A miss can be a map service hiccup, so it is only remembered briefly. */
const MISS_CACHE_MS = 30 * 1000;

/** "Manchester, Greater Manchester, England, United Kingdom" reads better cut short. */
function shortLabel(label: string): string {
  return label
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(", ");
}

/**
 * Checks a job site while the quote form is still on the location step.
 *  - Launch markets: the site must be found, exactly as when the brief is sent.
 *  - Other countries: a miss is reported but never blocks the brief.
 */
export async function GET(request: Request) {
  if (!rateLimit(`geocode:${clientIp(request)}`, 40, 10 * 60 * 1000)) {
    return NextResponse.json({ ok: false, error: "Too many requests." }, { status: 429 });
  }

  const params = new URL(request.url).searchParams;
  const countryCode = cleanString(params.get("country"), 4).toLowerCase();
  const query = cleanString(params.get("q"), 160);
  const market = getMarket(countryCode);
  const otherCountry = market ? undefined : getOtherCountry(countryCode);
  if (!market && !otherCountry) {
    return NextResponse.json({ ok: false, error: "Unknown country." }, { status: 400 });
  }
  if (query.length < 2) {
    return NextResponse.json({ ok: false, error: "Enter a city or postcode." }, { status: 400 });
  }
  const countryLabel = market?.name ?? otherCountry?.name ?? countryCode.toUpperCase();

  const key = `${countryCode}|${query.toLowerCase()}`;
  const now = Date.now();
  let point: GeocodeResult | null;
  const cached = cache.get(key);
  if (cached && now - cached.at < (cached.point ? CACHE_MS : MISS_CACHE_MS)) {
    point = cached.point;
  } else {
    point = market ? await geocode(market.code, query) : await geocodeAnywhere(query, countryCode);
    if (cache.size > 2000) cache.clear();
    cache.set(key, { at: now, point });
  }

  if (!point) {
    return NextResponse.json({
      ok: true,
      found: false,
      // Only launch markets need a pinned site, because matching is by distance.
      blocking: Boolean(market),
      message: market
        ? `We could not find "${query}" in ${countryLabel}. Try a nearby city or a full postcode.`
        : `We could not place "${query}" on the map of ${countryLabel}. You can still send your brief and we will confirm the site with you.`,
    });
  }

  return NextResponse.json({
    ok: true,
    found: true,
    label: shortLabel(point.label),
    latitude: point.latitude,
    longitude: point.longitude,
  });
}
