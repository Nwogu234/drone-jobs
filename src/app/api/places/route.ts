import { NextResponse } from "next/server";
import { getOtherCountry } from "@/config/countries";
import { getMarket } from "@/config/markets";
import { reversePlace, suggestPlaces, type PlaceSuggestion } from "@/lib/places";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cache = new Map<string, { at: number; suggestions: PlaceSuggestion[] }>();
const CACHE_MS = 10 * 60 * 1000;

/**
 * Address help for the quote form.
 *  - ?country=&q=        suggestions for what has been typed so far
 *  - ?country=&lat=&lon= the address at the visitor's current location
 */
export async function GET(request: Request) {
  if (!rateLimit(`places:${clientIp(request)}`, 150, 10 * 60 * 1000)) {
    return NextResponse.json({ ok: false, error: "Too many requests." }, { status: 429 });
  }

  const params = new URL(request.url).searchParams;
  const countryCode = cleanString(params.get("country"), 4).toLowerCase();
  const market = getMarket(countryCode);
  const otherCountry = market ? undefined : getOtherCountry(countryCode);
  if (!market && !otherCountry) {
    return NextResponse.json({ ok: false, error: "Unknown country." }, { status: 400 });
  }
  const iso = (market ? market.isoCode : countryCode).toLowerCase();
  const countryLabel = market?.name ?? otherCountry?.name ?? countryCode.toUpperCase();

  if (params.has("lat") || params.has("lon")) {
    const latitude = Number(params.get("lat"));
    const longitude = Number(params.get("lon"));
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) {
      return NextResponse.json({ ok: false, error: "Invalid position." }, { status: 400 });
    }
    const place = await reversePlace(latitude, longitude);
    if (!place) {
      return NextResponse.json({
        ok: true,
        found: false,
        message: "We could not turn your location into an address. Type the address instead.",
      });
    }
    if (place.countryCode && place.countryCode !== iso) {
      return NextResponse.json({
        ok: true,
        found: false,
        message: `Your current location is outside ${countryLabel}. Type the job site address, or go back and change the country.`,
      });
    }
    return NextResponse.json({ ok: true, found: true, suggestion: place });
  }

  const query = cleanString(params.get("q"), 160);
  if (query.length < 3) return NextResponse.json({ ok: true, suggestions: [] });

  const key = `${iso}|${query.toLowerCase()}`;
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && now - cached.at < CACHE_MS) {
    return NextResponse.json({ ok: true, suggestions: cached.suggestions });
  }
  const suggestions = await suggestPlaces(iso, query);
  if (suggestions.length > 0) {
    if (cache.size > 3000) cache.clear();
    cache.set(key, { at: now, suggestions });
  }
  return NextResponse.json({ ok: true, suggestions });
}
