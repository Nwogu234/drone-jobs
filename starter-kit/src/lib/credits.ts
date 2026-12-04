import { isUniqueViolation, sql } from "@/lib/db";

/**
 * Credits as a ledger: every change to a balance is a new row in
 * credit_ledger, nothing is ever overwritten, and the balance is the sum.
 * Each payment carries its Stripe id in external_ref, which is unique, so a
 * payment can never be counted twice (Stripe retries are harmless).
 * Spending goes through the spend_credits() database function, which locks
 * the account so two clicks at once cannot overspend. The app_user role can
 * only ADD ledger rows, never change or delete them.
 */

export type CreditReason = "welcome" | "purchase" | "subscription" | "spend" | "refund" | "admin" | "earned" | "expired";

export async function creditBalance(accountId: string): Promise<number> {
  const rows = await sql()`select coalesce(sum(delta), 0)::int as balance from credit_ledger where account_id = ${accountId}::uuid`;
  return Number(rows[0]?.balance ?? 0);
}

/**
 * Adds (or, for admin corrections, removes) credits. With an externalRef the
 * same payment can never be counted twice: a repeat returns false.
 */
export async function addCredits(entry: {
  accountId: string;
  delta: number;
  reason: CreditReason;
  externalRef?: string | null;
  note?: string | null;
  expiresAt?: string | null;
}): Promise<boolean> {
  if (!Number.isInteger(entry.delta) || entry.delta === 0) throw new Error("delta must be a non-zero whole number");
  try {
    await sql()`insert into credit_ledger (account_id, delta, reason, external_ref, note, expires_at)
                values (${entry.accountId}::uuid, ${entry.delta}, ${entry.reason}, ${entry.externalRef ?? null},
                        ${entry.note ?? null}, ${entry.expiresAt ?? null})`;
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false; // Unique external_ref: already counted.
    throw error;
  }
}

/** Spends credits in one locked step. Returns "ok", "insufficient" or "duplicate" (same reference spent before). */
export async function spendCredits(
  accountId: string,
  cost: number,
  reference: string,
  note?: string,
): Promise<"ok" | "insufficient" | "duplicate"> {
  const rows = await sql()`select spend_credits(${accountId}::uuid, ${cost}, ${reference}, ${note ?? null}) as result`;
  return rows[0]?.result as "ok" | "insufficient" | "duplicate";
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

export interface LedgerRow {
  id: string;
  created_at: string;
  delta: number;
  reason: string;
  expires_at: string | null;
  external_ref: string | null;
}

/** Works out which grants have expired by replaying the ledger. Pure, so it is easy to test. */
export function computeExpiry(rows: LedgerRow[], now: Date = new Date()): Map<string, number> {
  const time = (value: string) => new Date(value).getTime();
  const events = rows.filter((r) => r.reason !== "expired").sort((a, b) => time(a.created_at) - time(b.created_at));
  const buckets: { id: string; remaining: number; expiresAt: number | null }[] = [];
  const expired = new Map<string, number>();
  const expireUntil = (at: number) => {
    for (const b of buckets) {
      if (b.expiresAt !== null && b.expiresAt <= at && b.remaining > 0) {
        expired.set(b.id, b.remaining);
        b.remaining = 0;
      }
    }
  };
  for (const row of events) {
    expireUntil(time(row.created_at));
    if (row.delta > 0) {
      buckets.push({ id: row.id, remaining: row.delta, expiresAt: row.expires_at ? time(row.expires_at) : null });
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
export async function expireCredits(accountId: string): Promise<number> {
  const rows = (await sql()`select id, created_at::text, delta, reason, expires_at::text, external_ref
                            from credit_ledger where account_id = ${accountId}::uuid`) as LedgerRow[];
  if (!rows.some((r) => r.expires_at)) return 0;
  const done = new Set(rows.filter((r) => r.reason === "expired").map((r) => r.external_ref));
  let removed = 0;
  for (const [grantId, credits] of computeExpiry(rows)) {
    if (done.has(`expire:${grantId}`)) continue;
    const added = await addCredits({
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
