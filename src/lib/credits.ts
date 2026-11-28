import { createHmac, timingSafeEqual } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { absoluteUrl } from "@/config/site";
import { MAX_QUOTES_PER_JOB } from "@/config/credits";

// ---------------------------------------------------------------------------
// Balances
// ---------------------------------------------------------------------------

export async function creditBalance(supabase: SupabaseClient, pilotId: string): Promise<number> {
  const { data, error } = await supabase.from("credit_ledger").select("delta").eq("pilot_id", pilotId);
  if (error) throw new Error(error.message);
  return (data ?? []).reduce((sum, row) => sum + (row.delta as number), 0);
}

/** Balances for many pilots at once, for /admin. */
export async function creditBalances(supabase: SupabaseClient): Promise<Map<string, number>> {
  const { data, error } = await supabase.from("credit_ledger").select("pilot_id, delta").limit(100000);
  if (error) throw new Error(error.message);
  const balances = new Map<string, number>();
  for (const row of data ?? []) {
    balances.set(row.pilot_id as string, (balances.get(row.pilot_id as string) ?? 0) + (row.delta as number));
  }
  return balances;
}

export type CreditReason = "welcome" | "purchase" | "pro_monthly" | "refund" | "admin" | "job";

/**
 * Adds (or, for admin corrections, removes) credits. With an external
 * reference the same payment can never be counted twice: a repeat returns false.
 */
export async function addCredits(
  supabase: SupabaseClient,
  entry: {
    pilotId: string;
    delta: number;
    reason: CreditReason;
    briefId?: string | null;
    externalRef?: string | null;
    note?: string | null;
  },
): Promise<boolean> {
  const { error } = await supabase.from("credit_ledger").insert({
    pilot_id: entry.pilotId,
    delta: entry.delta,
    reason: entry.reason,
    brief_id: entry.briefId ?? null,
    external_ref: entry.externalRef ?? null,
    note: entry.note ?? null,
  });
  if (error) {
    if (error.code === "23505") return false;
    throw new Error(error.message);
  }
  return true;
}

export type PlaceQuoteResult = "ok" | "duplicate" | "full" | "insufficient";

/** Spends credits and saves the quote in one locked database step. */
export async function placeQuote(
  supabase: SupabaseClient,
  quote: {
    briefId: string;
    pilotId: string;
    cost: number;
    priceFrom: number;
    priceTo: number | null;
    currency: string;
    message: string | null;
    distanceKm: number | null;
    source: "auto" | "manual";
  },
): Promise<PlaceQuoteResult> {
  const { data, error } = await supabase.rpc("place_quote", {
    p_brief: quote.briefId,
    p_pilot: quote.pilotId,
    p_cost: quote.cost,
    p_price_from: quote.priceFrom,
    p_price_to: quote.priceTo,
    p_currency: quote.currency,
    p_message: quote.message,
    p_distance: quote.distanceKm,
    p_source: quote.source,
    p_max: MAX_QUOTES_PER_JOB,
  });
  if (error) throw new Error(error.message);
  return data as PlaceQuoteResult;
}

/**
 * Gives back every credit spent on a job, for a fake or spam lead.
 * Safe to run twice: each spend is refunded at most once.
 */
export async function refundBrief(supabase: SupabaseClient, briefId: string): Promise<number> {
  const { data, error } = await supabase
    .from("credit_ledger")
    .select("id, pilot_id, delta")
    .eq("brief_id", briefId)
    .eq("reason", "quote");
  if (error) throw new Error(error.message);
  let refunded = 0;
  for (const row of data ?? []) {
    const added = await addCredits(supabase, {
      pilotId: row.pilot_id as string,
      delta: -(row.delta as number),
      reason: "refund",
      briefId,
      externalRef: `refund:${row.id as string}`,
      note: "Fake or spam lead",
    });
    if (added) refunded += 1;
  }
  return refunded;
}

// ---------------------------------------------------------------------------
// Job links
// A job link names one job and one pilot and is signed, so it cannot be
// changed to another pilot. It lets that pilot see the job and quote on it.
// ---------------------------------------------------------------------------

function linkSecret(): string {
  const secret =
    process.env.LEAD_LINK_SECRET || process.env.SUPABASE_APP_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("No secret is set for signing job links.");
  return secret;
}

function uuidBytes(id: string): Buffer {
  return Buffer.from(id.replace(/-/g, ""), "hex");
}

function bytesToUuid(bytes: Buffer): string {
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function signature(payload: Buffer): Buffer {
  return createHmac("sha256", linkSecret()).update("lead-link-v1").update(payload).digest().subarray(0, 12);
}

export function leadCode(briefId: string, pilotId: string): string {
  const payload = Buffer.concat([uuidBytes(briefId), uuidBytes(pilotId)]);
  return Buffer.concat([payload, signature(payload)]).toString("base64url");
}

export function leadUrl(briefId: string, pilotId: string): string {
  return absoluteUrl(`/lead/${leadCode(briefId, pilotId)}`);
}

export function readLeadCode(code: unknown): { briefId: string; pilotId: string } | null {
  if (typeof code !== "string" || !/^[A-Za-z0-9_-]{50,70}$/.test(code)) return null;
  const bytes = Buffer.from(code, "base64url");
  if (bytes.length !== 44) return null;
  const payload = bytes.subarray(0, 32);
  const given = bytes.subarray(32);
  let expected: Buffer;
  try {
    expected = signature(payload);
  } catch {
    return null;
  }
  if (!timingSafeEqual(given, expected)) return null;
  return { briefId: bytesToUuid(payload.subarray(0, 16)), pilotId: bytesToUuid(payload.subarray(16)) };
}
