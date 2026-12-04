import { createHmac, timingSafeEqual } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { absoluteUrl } from "@/config/site";
import { MAX_QUOTES_PER_JOB } from "@/config/credits";
import { selectAll } from "@/lib/select-all";

// ---------------------------------------------------------------------------
// Balances
// ---------------------------------------------------------------------------

export async function creditBalance(supabase: SupabaseClient, pilotId: string): Promise<number> {
  await expireCredits(supabase, pilotId).catch((e) => console.error("[credits] expiry failed", e));
  const rows = await selectAll<{ delta: number }>((from, to) =>
    supabase.from("credit_ledger").select("id, delta").eq("pilot_id", pilotId).order("id").range(from, to),
  );
  return rows.reduce((sum, row) => sum + row.delta, 0);
}

/** Balances for many pilots at once, for /admin. */
export async function creditBalances(supabase: SupabaseClient): Promise<Map<string, number>> {
  const rows = await selectAll<{ pilot_id: string; delta: number }>((from, to) =>
    supabase.from("credit_ledger").select("id, pilot_id, delta").order("id").range(from, to),
  );
  const balances = new Map<string, number>();
  for (const row of rows) {
    balances.set(row.pilot_id as string, (balances.get(row.pilot_id as string) ?? 0) + (row.delta as number));
  }
  return balances;
}

export type CreditReason =
  | "welcome"
  | "purchase"
  | "pro_monthly"
  | "refund"
  | "admin"
  | "job"
  | "expired"
  | "review"
  | "referral";

// ---------------------------------------------------------------------------
// Expiring credits
// Job credits carry expires_at. Spends use the soonest-expiring credits first,
// and whatever is left at expiry is removed with one 'expired' row per grant
// (external_ref "expire:<grant id>", so it is never written twice).
// ---------------------------------------------------------------------------

interface LedgerRow {
  id: string;
  created_at: string;
  delta: number;
  reason: string;
  expires_at: string | null;
  external_ref: string | null;
}

export interface CreditExpiryState {
  /** Grant id to credits that should be removed because they expired unused. */
  expired: Map<string, number>;
  /** Credits still live that will expire, soonest first. */
  upcoming: { grantId: string; credits: number; expiresAt: string }[];
}

/** Works out which credits have expired by replaying the ledger. Pure, for testing. */
export function computeExpiry(rows: LedgerRow[], now: Date = new Date()): CreditExpiryState {
  const events = rows
    .filter((r) => r.reason !== "expired")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const buckets: { id: string; remaining: number; expiresAt: number | null; expiresIso: string | null }[] = [];
  const expired = new Map<string, number>();
  const expireUntil = (time: number) => {
    for (const b of buckets) {
      if (b.expiresAt !== null && b.expiresAt <= time && b.remaining > 0) {
        expired.set(b.id, b.remaining);
        b.remaining = 0;
      }
    }
  };
  for (const row of events) {
    expireUntil(Date.parse(row.created_at));
    if (row.delta > 0) {
      const at = row.expires_at ? Date.parse(row.expires_at) : null;
      buckets.push({ id: row.id, remaining: row.delta, expiresAt: at, expiresIso: row.expires_at });
    } else {
      let owed = -row.delta;
      const order = buckets
        .filter((b) => b.remaining > 0)
        .sort((a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity));
      for (const b of order) {
        if (owed <= 0) break;
        const take = Math.min(owed, b.remaining);
        b.remaining -= take;
        owed -= take;
      }
    }
  }
  expireUntil(now.getTime());
  const upcoming = buckets
    .filter((b) => b.remaining > 0 && b.expiresAt !== null)
    .sort((a, b) => (a.expiresAt as number) - (b.expiresAt as number))
    .map((b) => ({ grantId: b.id, credits: b.remaining, expiresAt: b.expiresIso as string }));
  return { expired, upcoming };
}

async function ledgerRows(supabase: SupabaseClient, pilotId: string): Promise<LedgerRow[]> {
  return selectAll<LedgerRow>((from, to) =>
    supabase
      .from("credit_ledger")
      .select("id, created_at, delta, reason, expires_at, external_ref")
      .eq("pilot_id", pilotId)
      .order("id")
      .range(from, to),
  );
}

/** Writes 'expired' rows for any of this pilot's credits that ran out unused. Returns the state. */
export async function expireCredits(supabase: SupabaseClient, pilotId: string): Promise<CreditExpiryState> {
  const rows = await ledgerRows(supabase, pilotId);
  if (!rows.some((r) => r.expires_at)) return { expired: new Map(), upcoming: [] };
  const state = computeExpiry(rows);
  const done = new Set(rows.filter((r) => r.reason === "expired").map((r) => r.external_ref));
  for (const [grantId, credits] of state.expired) {
    if (done.has(`expire:${grantId}`)) continue;
    await addCredits(supabase, {
      pilotId,
      delta: -credits,
      reason: "expired",
      externalRef: `expire:${grantId}`,
      note: "Job credits expired unused",
    });
  }
  return state;
}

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
    expiresAt?: string | null;
  },
): Promise<boolean> {
  const { error } = await supabase.from("credit_ledger").insert({
    pilot_id: entry.pilotId,
    delta: entry.delta,
    reason: entry.reason,
    brief_id: entry.briefId ?? null,
    external_ref: entry.externalRef ?? null,
    note: entry.note ?? null,
    ...(entry.expiresAt ? { expires_at: entry.expiresAt } : {}),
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
  // Remove expired credits first, so the balance check only counts live ones.
  // If that fails, stop: spending against credits that should have expired could leave a negative balance.
  await expireCredits(supabase, quote.pilotId);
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

export function linkSecret(): string {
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
