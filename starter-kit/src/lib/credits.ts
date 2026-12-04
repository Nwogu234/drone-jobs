import type { SupabaseClient } from "@supabase/supabase-js";
import { selectAll } from "@/lib/select-all";

/**
 * Credits as a ledger: every change to a balance is a new row in
 * credit_ledger, nothing is ever overwritten, and the balance is the sum.
 * Each payment carries its Stripe id in external_ref, which is unique, so a
 * payment can never be counted twice (Stripe retries are harmless).
 * Spending goes through the spend_credits() database function, which locks
 * the account so two clicks at once cannot overspend.
 */

export type CreditReason = "welcome" | "purchase" | "subscription" | "spend" | "refund" | "admin" | "earned" | "expired";

export async function creditBalance(supabase: SupabaseClient, accountId: string): Promise<number> {
  const { data, error } = await supabase.rpc("credit_balance", { p_account: accountId });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

/**
 * Adds (or, for admin corrections, removes) credits. With an externalRef the
 * same payment can never be counted twice: a repeat returns false.
 */
export async function addCredits(
  supabase: SupabaseClient,
  entry: {
    accountId: string;
    delta: number;
    reason: CreditReason;
    externalRef?: string | null;
    note?: string | null;
    expiresAt?: string | null;
  },
): Promise<boolean> {
  if (!Number.isInteger(entry.delta) || entry.delta === 0) throw new Error("delta must be a non-zero whole number");
  const { error } = await supabase.from("credit_ledger").insert({
    account_id: entry.accountId,
    delta: entry.delta,
    reason: entry.reason,
    external_ref: entry.externalRef ?? null,
    note: entry.note ?? null,
    expires_at: entry.expiresAt ?? null,
  });
  if (!error) return true;
  if (error.code === "23505") return false; // Unique external_ref: already counted.
  throw new Error(error.message);
}

/** Spends credits in one locked step. Returns "ok", "insufficient" or "duplicate" (same reference spent before). */
export async function spendCredits(
  supabase: SupabaseClient,
  accountId: string,
  cost: number,
  reference: string,
  note?: string,
): Promise<"ok" | "insufficient" | "duplicate"> {
  const { data, error } = await supabase.rpc("spend_credits", {
    p_account: accountId,
    p_cost: cost,
    p_ref: reference,
    p_note: note ?? null,
  });
  if (error) throw new Error(error.message);
  return data as "ok" | "insufficient" | "duplicate";
}

export function addMonths(from: Date, months: number): Date {
  const date = new Date(from);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date;
}

// ---------------------------------------------------------------------------
// Expiring free credits
// Free grants can carry expires_at. Spends use the soonest-expiring credits
// first, and whatever is left at expiry is removed with one 'expired' row per
// grant (external_ref "expire:<grant id>", so it is never written twice).
// The daily job /api/cron/credit-expiry runs this for every account.
// ---------------------------------------------------------------------------

interface LedgerRow {
  id: string;
  created_at: string;
  delta: number;
  reason: string;
  expires_at: string | null;
  external_ref: string | null;
}

/** Works out which grants have expired by replaying the ledger. Pure, so it is easy to test. */
export function computeExpiry(rows: LedgerRow[], now: Date = new Date()): Map<string, number> {
  const events = rows.filter((r) => r.reason !== "expired").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const buckets: { id: string; remaining: number; expiresAt: number | null }[] = [];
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
      buckets.push({ id: row.id, remaining: row.delta, expiresAt: row.expires_at ? Date.parse(row.expires_at) : null });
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
  return expired;
}

/** Writes 'expired' rows for any of this account's free credits that ran out unused. Returns how many were removed. */
export async function expireCredits(supabase: SupabaseClient, accountId: string): Promise<number> {
  const rows = await selectAll<LedgerRow>((from, to) =>
    supabase
      .from("credit_ledger")
      .select("id, created_at, delta, reason, expires_at, external_ref")
      .eq("account_id", accountId)
      .order("id")
      .range(from, to),
  );
  if (!rows.some((r) => r.expires_at)) return 0;
  const done = new Set(rows.filter((r) => r.reason === "expired").map((r) => r.external_ref));
  let removed = 0;
  for (const [grantId, credits] of computeExpiry(rows)) {
    if (done.has(`expire:${grantId}`)) continue;
    const added = await addCredits(supabase, {
      accountId,
      delta: -credits,
      reason: "expired",
      externalRef: `expire:${grantId}`,
      note: "Free credits expired unused",
    });
    if (added) removed += credits;
  }
  return removed;
}
