import { createHash, randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { absoluteUrl } from "@/config/site";
import { getMarket, type MarketCode } from "@/config/markets";
import { formatMoney } from "@/config/services";
import { setActor } from "@/lib/actor";
import { readLeadCode } from "@/lib/credits";
import { DEFAULT_TRAVEL_RADIUS_KM, haversineKm, type GeoPoint } from "@/lib/geo";
import type { Pilot, PilotBidRule, PublicBid } from "@/lib/types";

/** Most automatic bids a single brief can receive. */
export const MAX_AUTO_BIDS = 8;

// ---------------------------------------------------------------------------
// Private settings links
// ---------------------------------------------------------------------------

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isTokenShape(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{32,64}$/.test(token);
}

export function pilotSettingsUrl(token: string): string {
  return absoluteUrl(`/pilot/bids/${token}`);
}

/**
 * Creates a fresh private link for a pilot. Any older link stops working,
 * because only the newest token's hash is kept.
 */
export async function issuePilotLink(supabase: SupabaseClient, pilotId: string): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  const { error } = await supabase
    .from("pilot_access")
    .upsert({ pilot_id: pilotId, token_sha256: hashToken(token), created_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  return token;
}

/** Days a requested replacement link stays usable before it is first opened. */
const PENDING_LINK_DAYS = 7;

/**
 * A pilot asked for their link by email (F40). The new link is kept as
 * "pending" and the current one keeps working, so a lost email or a
 * stranger's request never locks the pilot out. The first time the new link
 * is opened it replaces the old one. Before the launch SQL adds the pending
 * column, this replaces the link straight away, as before.
 */
export async function issuePendingPilotLink(supabase: SupabaseClient, pilotId: string): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  const { data, error } = await supabase
    .from("pilot_access")
    .update({ pending_sha256: hashToken(token), pending_created_at: new Date().toISOString() })
    .eq("pilot_id", pilotId)
    .select("pilot_id");
  if (error || !data || data.length === 0) return issuePilotLink(supabase, pilotId);
  return token;
}

/** The pilot a private link belongs to, or null for an unknown link. */
export async function pilotFromToken(supabase: SupabaseClient, token: string): Promise<Pilot | null> {
  if (!isTokenShape(token)) return null;
  const hash = hashToken(token);
  const { data: current, error } = await supabase
    .from("pilot_access")
    .select("pilot_id")
    .eq("token_sha256", hash)
    .maybeSingle();
  if (error) throw new Error(error.message);
  let access = current;
  if (!access) {
    // A replacement link opened for the first time: it becomes the pilot's link.
    const since = new Date(Date.now() - PENDING_LINK_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { data: promoted, error: pendingError } = await supabase
      .from("pilot_access")
      .update({ token_sha256: hash, pending_sha256: null, pending_created_at: null, created_at: new Date().toISOString() })
      .eq("pending_sha256", hash)
      .gte("pending_created_at", since)
      .select("pilot_id");
    if (!pendingError && promoted && promoted.length > 0) access = promoted[0];
  }
  if (!access) return null;
  const { data: pilot, error: pilotError } = await supabase
    .from("pilots")
    .select("*")
    .eq("id", access.pilot_id)
    .maybeSingle();
  if (pilotError) throw new Error(pilotError.message);
  if (pilot) setActor({ type: "pilot", id: pilot.id, name: pilot.business_name });
  return (pilot as Pilot | null) ?? null;
}

// ---------------------------------------------------------------------------
// Bids
// ---------------------------------------------------------------------------

export function formatBidPrice(
  priceFrom: number,
  priceTo: number | null,
  marketCode: string,
): string {
  const market = getMarket(marketCode);
  const money = (n: number) =>
    market ? formatMoney(n, market.code as MarketCode) : n.toLocaleString("en-GB");
  return priceTo && priceTo > priceFrom ? `${money(priceFrom)} to ${money(priceTo)}` : money(priceFrom);
}

export interface AutoBidCandidate {
  pilot: Pilot;
  rule: PilotBidRule;
  distanceKm: number;
}

/**
 * Pilots whose standing quote fits the brief: active rule for the service,
 * the job inside their bid distance, and timing they accept. Pro pilots
 * first, then nearest.
 */
export function pickAutoBids(
  site: GeoPoint,
  urgency: string,
  pilots: Pilot[],
  rules: PilotBidRule[],
): AutoBidCandidate[] {
  const pilotsById = new Map(pilots.map((p) => [p.id, p]));
  const candidates: AutoBidCandidate[] = [];
  for (const rule of rules) {
    if (!rule.is_active) continue;
    const pilot = pilotsById.get(rule.pilot_id);
    if (!pilot || pilot.is_verified === false) continue;
    if (rule.urgencies.length > 0 && !rule.urgencies.includes(urgency)) continue;
    const distanceKm = haversineKm(site, pilot);
    const limit = rule.max_distance_km ?? pilot.travel_radius_km ?? DEFAULT_TRAVEL_RADIUS_KM;
    if (distanceKm > limit) continue;
    candidates.push({ pilot, rule, distanceKm });
  }
  return candidates
    .sort((a, b) => Number(Boolean(b.pilot.is_pro)) - Number(Boolean(a.pilot.is_pro)) || a.distanceKm - b.distanceKm)
    .slice(0, MAX_AUTO_BIDS);
}

export function toPublicBid(candidate: AutoBidCandidate, marketCode: string): PublicBid {
  const { pilot, rule, distanceKm } = candidate;
  return {
    pilotName: pilot.business_name,
    city: pilot.city,
    distanceKm: Math.round(distanceKm),
    price: formatBidPrice(rule.price_from, rule.price_to, marketCode),
    message: rule.message,
    certification: pilot.certification_level,
    insured: Boolean(pilot.has_commercial_insurance),
    isPro: Boolean(pilot.is_pro),
  };
}

/**
 * The pilot behind a request: their private settings link (`token`) or a
 * signed job link (`code`). Returns null when neither checks out.
 */
export async function pilotFromAuth(
  supabase: SupabaseClient,
  auth: { token?: unknown; code?: unknown },
): Promise<{ pilot: Pilot; briefId: string | null } | null> {
  const lead = readLeadCode(auth.code);
  if (lead) {
    const { data, error } = await supabase.from("pilots").select("*").eq("id", lead.pilotId).maybeSingle();
    if (error) throw new Error(error.message);
    if (data) setActor({ type: "pilot", id: data.id, name: data.business_name });
    return data ? { pilot: data as Pilot, briefId: lead.briefId } : null;
  }
  if (typeof auth.token === "string") {
    const pilot = await pilotFromToken(supabase, auth.token);
    return pilot ? { pilot, briefId: null } : null;
  }
  return null;
}

/** How long a job link can still be used to pay or turn on alerts (F14). */
export const LEAD_LINK_BILLING_DAYS = 30;

/**
 * A job link is permanent so a pilot can always look back at the job, but it
 * only allows paying or turning on alerts while the job is recent.
 */
export async function leadLinkIsFresh(supabase: SupabaseClient, briefId: string): Promise<boolean> {
  const { data, error } = await supabase.from("job_briefs").select("created_at").eq("id", briefId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.created_at) return false;
  return Date.now() - Date.parse(data.created_at as string) < LEAD_LINK_BILLING_DAYS * 24 * 60 * 60 * 1000;
}
