import { NextResponse } from "next/server";
import { getMarket } from "@/config/markets";
import { isServiceSlug, isUrgency } from "@/config/services";
import { isTokenShape, pilotFromToken } from "@/lib/bids";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import { cleanMultiline } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

function wholeNumber(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value.replace(/[^\d.]/g, "")) : Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100_000_000 ? Math.round(n) : null;
}

/** Saves a pilot's automatic bid rules. The private link's token is the only key. */
export async function POST(request: Request) {
  if (!rateLimit(`pilot-bids:${clientIp(request)}`, 30, 10 * 60 * 1000)) {
    return fail("Too many saves. Wait a few minutes and try again.", 429);
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Invalid request body.", 400);
  }
  if (!isTokenShape(body.token)) return fail("This link is not valid. Ask for a new one.", 401);
  if (!Array.isArray(body.rules)) return fail("Nothing to save.", 400);

  try {
    const supabase = getServiceClient();
    const pilot = await pilotFromToken(supabase, body.token);
    if (!pilot) return fail("This link has expired. Ask for a new one.", 401);
    const market = getMarket(pilot.country_code);

    const rows = [];
    const seen = new Set<string>();
    for (const raw of body.rules.slice(0, 20) as Record<string, unknown>[]) {
      const slug = raw?.service_slug;
      if (!isServiceSlug(slug) || seen.has(slug)) continue;
      seen.add(slug);
      const active = raw.is_active === true;
      const priceFrom = wholeNumber(raw.price_from);
      const priceTo = raw.price_to === "" || raw.price_to == null ? null : wholeNumber(raw.price_to);
      if (active && (priceFrom === null || priceFrom === 0)) {
        return fail("Enter a starting price for every service you switch on.", 400);
      }
      if (priceFrom !== null && priceTo !== null && priceTo < priceFrom) {
        return fail("The top of a price range cannot be lower than the starting price.", 400);
      }
      const distance = raw.max_distance_km === "" || raw.max_distance_km == null ? null : wholeNumber(raw.max_distance_km);
      const urgencies = Array.isArray(raw.urgencies) ? Array.from(new Set(raw.urgencies.filter(isUrgency))) : [];
      if (active && urgencies.length === 0) {
        return fail("Choose at least one timing for every service you switch on.", 400);
      }
      rows.push({
        pilot_id: pilot.id,
        service_slug: slug,
        is_active: active,
        price_from: priceFrom ?? 0,
        price_to: priceTo && priceTo > (priceFrom ?? 0) ? priceTo : null,
        max_distance_km: distance ? Math.min(Math.max(distance, 1), 2000) : null,
        urgencies,
        message: cleanMultiline(raw.message, 600) || null,
        updated_at: new Date().toISOString(),
      });
    }

    if (rows.length > 0) {
      const { error } = await supabase.from("pilot_bid_rules").upsert(rows);
      if (error) throw new Error(error.message);
    }
    if ("weekly_cap" in body) {
      const cap = body.weekly_cap === "" || body.weekly_cap == null ? null : wholeNumber(body.weekly_cap);
      const { error: capError } = await supabase
        .from("pilots")
        .update({ auto_bid_weekly_cap: cap && cap > 0 ? Math.min(cap, 500) : null })
        .eq("id", pilot.id);
      if (capError) console.error("[pilot-bids] could not save weekly cap", capError.message);
    }
    return NextResponse.json({
      ok: true,
      active: rows.filter((r) => r.is_active).length,
      currency: market?.currency ?? "",
    });
  } catch (error) {
    if (error instanceof ConfigError) return fail("Saving is not switched on yet.", 503);
    console.error("[pilot-bids] save failed", error);
    return fail("Your settings were not saved. Try again.", 500);
  }
}
