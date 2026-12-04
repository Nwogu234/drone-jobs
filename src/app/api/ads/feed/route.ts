import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { isTestName } from "@/config/test-data";
import { SERVICE_SLUGS } from "@/config/services";
import { haversineKm } from "@/lib/geo";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * Data for the Google Ads script (docs/ads/google-ads-script.js), which runs
 * inside the Google Ads account once an hour.
 *
 *  - coverage: circles where at least `min` signed-up pilots can reach a job.
 *    The script shows ads only inside these circles, so money is never spent
 *    where nobody can quote. No circles means the ads stay off.
 *  - services: how many covered pilots offer each service, so ad groups for
 *    services nobody offers stay paused.
 *  - requests: real quote requests that came from an ad in the last `days`
 *    days, per keyword, with whether a pilot quoted and whether the client hired.
 *
 * Only rounded locations and counts leave the server: no names, emails or
 * exact addresses. Protected by the ADS_FEED_KEY environment variable, sent
 * as ?key= (Google Ads scripts cannot always set headers reliably).
 */

const MAX_CIRCLES = 100;
const MIN_RADIUS_KM = 10;
const MAX_RADIUS_KM = 80;

function keyMatches(given: string | null): boolean {
  const expected = process.env.ADS_FEED_KEY ?? "";
  if (expected.length < 24 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

interface PilotRow {
  id: string;
  business_name: string;
  country_code: string;
  latitude: number;
  longitude: number;
  travel_radius_km: number | null;
  specialties: string[] | null;
  is_verified: boolean | null;
  suspended_at?: string | null;
}

interface Circle {
  latitude: number;
  longitude: number;
  radiusKm: number;
  pilots: number;
  services: string[];
  country: string;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (!keyMatches(url.searchParams.get("key"))) {
    return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 401 });
  }
  const countries = (url.searchParams.get("countries") ?? "uk,ie")
    .split(",")
    .map((c) => c.trim().toLowerCase())
    .filter((c) => /^[a-z]{2}$/.test(c));
  const min = Math.min(10, Math.max(1, Number(url.searchParams.get("min")) || 2));
  const days = Math.min(90, Math.max(1, Number(url.searchParams.get("days")) || 30));

  try {
    const supabase = getServiceClient();
    const { data: pilotData, error: pilotError } = await supabase
      .from("pilots")
      .select("*")
      .in("country_code", countries)
      .eq("is_verified", true);
    if (pilotError) throw new Error(pilotError.message);
    const pilots = ((pilotData ?? []) as PilotRow[]).filter(
      (p) => !p.suspended_at && !isTestName(p.business_name) && Number.isFinite(p.latitude) && Number.isFinite(p.longitude),
    );

    // A circle around each pilot's base, kept when enough pilots can reach its centre.
    const candidates: Circle[] = [];
    for (const pilot of pilots) {
      const radiusKm = Math.min(MAX_RADIUS_KM, Math.max(MIN_RADIUS_KM, pilot.travel_radius_km ?? 50));
      const reach = pilots.filter((other) => haversineKm(pilot, other) <= (other.travel_radius_km ?? 50));
      if (reach.length < min) continue;
      const services = new Set<string>();
      for (const other of reach) for (const s of other.specialties ?? []) services.add(s);
      candidates.push({
        latitude: Math.round(pilot.latitude * 100) / 100,
        longitude: Math.round(pilot.longitude * 100) / 100,
        radiusKm,
        pilots: reach.length,
        services: [...services].filter((s) => (SERVICE_SLUGS as readonly string[]).includes(s)).sort(),
        country: pilot.country_code,
      });
    }
    // Busiest areas first; drop circles that mostly repeat one already chosen.
    candidates.sort((a, b) => b.pilots - a.pilots || b.radiusKm - a.radiusKm);
    const coverage: Circle[] = [];
    for (const c of candidates) {
      if (coverage.length >= MAX_CIRCLES) break;
      const repeats = coverage.some((kept) => haversineKm(kept, c) + c.radiusKm <= kept.radiusKm * 1.15);
      if (!repeats) coverage.push(c);
    }

    const services: Record<string, number> = {};
    for (const slug of SERVICE_SLUGS) {
      services[slug] = pilots.filter(
        (p) => (p.specialties ?? []).includes(slug) && coverage.some((c) => haversineKm(c, p) <= c.radiusKm + 5),
      ).length;
    }

    // Real job requests from ads.
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const { data: adRows, error: adError } = await supabase
      .from("ad_attributions")
      .select("brief_id, created_at, campaign, ad_group, keyword, is_test")
      .gte("created_at", since)
      .eq("is_test", false);
    const requests: Array<{ campaign: string | null; adGroup: string | null; keyword: string | null; quoted: boolean; hired: boolean; at: string }> = [];
    if (!adError && adRows && adRows.length > 0) {
      const ids = adRows.map((r) => r.brief_id as string);
      const [{ data: bidRows }, { data: briefRows }] = await Promise.all([
        supabase.from("bids").select("brief_id").in("brief_id", ids),
        supabase.from("job_briefs").select("id, client_status").in("id", ids),
      ]);
      const quoted = new Set((bidRows ?? []).map((b) => b.brief_id as string));
      const hired = new Set((briefRows ?? []).filter((b) => b.client_status === "hired").map((b) => b.id as string));
      for (const r of adRows) {
        requests.push({
          campaign: r.campaign as string | null,
          adGroup: r.ad_group as string | null,
          keyword: r.keyword as string | null,
          quoted: quoted.has(r.brief_id as string),
          hired: hired.has(r.brief_id as string),
          at: r.created_at as string,
        });
      }
    }

    return NextResponse.json(
      {
        ok: true,
        generatedAt: new Date().toISOString(),
        settings: { countries, minPilotsPerArea: min, days },
        activePilots: pilots.length,
        coverage,
        services,
        requests,
        attributionReady: !adError,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[ads/feed]", error);
    return NextResponse.json({ ok: false, error: "Feed unavailable." }, { status: 500 });
  }
}
