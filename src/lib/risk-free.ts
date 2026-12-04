import { randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  REFERRAL_CREDITS,
  REFERRAL_REWARDS_PER_30_DAYS,
  REFERRAL_WELCOME_BONUS,
  REFUND_AFTER_DAYS,
  REVIEW_OPENS_AFTER_HOURS,
  REVIEW_REWARD_CREDITS,
  REVIEW_REWARD_MIN_RATING,
  REVIEW_REWARDS_PER_30_DAYS,
  REFUNDS_PER_30_DAYS,
  RISK_FREE_FROM,
  earnedCreditExpiry,
  refundCredits,
} from "@/config/credits";
import { absoluteUrl } from "@/config/site";
import { addCredits } from "@/lib/credits";
import { REFERRAL_CODE_SHAPE } from "@/lib/referral-code";
import { selectAll } from "@/lib/select-all";

/**
 * Low-risk quoting: automatic part-refunds of quote credits, and credits pilots
 * earn from good reviews and from inviting other pilots.
 * Tables: supabase/risk-free-quoting-2026-12-04.sql. Amounts: src/config/credits.ts.
 */

const DAY = 24 * 60 * 60 * 1000;

/** Every automatic refund's ledger note starts with this, so the monthly cap can count them. */
export const AUTO_REFUND_NOTE = "Low-risk quoting";

export interface RefundedQuote {
  pilotId: string;
  credits: number;
}

/**
 * Part-refunds every quote on a request where the client hired nobody,
 * REFUND_AFTER_DAYS after the quote was sent: REFUND_SHARE of the credits
 * back, as credits that expire after EARNED_CREDIT_EXPIRY_DAYS (spent first).
 * Only quotes sent on or after RISK_FREE_FROM, at most REFUNDS_PER_30_DAYS per
 * pilot in 30 days (a quote over the cap is marked and never refunded later).
 * Safe to run twice: each spend is refunded at most once (the same key the
 * admin "fake lead" refund uses, so the two never stack).
 * Returns only the refunds made by this call.
 */
export async function refundQuotesForBrief(
  supabase: SupabaseClient,
  briefId: string,
  now = Date.now(),
): Promise<RefundedQuote[]> {
  const { data: brief } = await supabase.from("job_briefs").select("client_status").eq("id", briefId).maybeSingle();
  if (!brief || brief.client_status === "hired") return [];
  const { data, error } = await supabase
    .from("credit_ledger")
    .select("id, pilot_id, delta, created_at")
    .eq("brief_id", briefId)
    .eq("reason", "quote")
    .gte("created_at", RISK_FREE_FROM)
    .lte("created_at", new Date(now - REFUND_AFTER_DAYS * DAY).toISOString());
  if (error) throw new Error(error.message);
  const refunded: RefundedQuote[] = [];
  for (const row of data ?? []) {
    const spent = -(row.delta as number);
    if (spent <= 0) continue;
    const pilotId = row.pilot_id as string;
    const capKey = `refund-capped:${row.id as string}`;
    const { data: capped } = await supabase.from("sent_notices").select("key").eq("key", capKey).maybeSingle();
    if (capped) continue;
    const { data: done } = await supabase
      .from("credit_ledger")
      .select("id")
      .eq("external_ref", `refund:${row.id as string}`)
      .maybeSingle();
    if (done) continue;
    const { count, error: countError } = await supabase
      .from("credit_ledger")
      .select("id", { count: "exact", head: true })
      .eq("pilot_id", pilotId)
      .eq("reason", "refund")
      .like("note", `${AUTO_REFUND_NOTE}%`)
      .gte("created_at", new Date(now - 30 * DAY).toISOString());
    if (countError) throw new Error(countError.message);
    if ((count ?? 0) >= REFUNDS_PER_30_DAYS) {
      await supabase.from("sent_notices").insert({ key: capKey });
      continue;
    }
    const credits = refundCredits(spent);
    const added = await addCredits(supabase, {
      pilotId,
      delta: credits,
      reason: "refund",
      briefId,
      externalRef: `refund:${row.id as string}`,
      note: `${AUTO_REFUND_NOTE}: client hired nobody within ${REFUND_AFTER_DAYS} days`,
      expiresAt: earnedCreditExpiry(new Date(now)),
    });
    if (added) refunded.push({ pilotId, credits });
  }
  return refunded;
}

/**
 * The client chose a pilot after that pilot's quote was part-refunded (a late
 * decision, or a client and pilot working together to farm refunds): take the
 * credits back. Returns the credits taken back (0 if none).
 */
export async function reverseRefundOnHire(supabase: SupabaseClient, briefId: string, pilotId: string): Promise<number> {
  const { data } = await supabase
    .from("credit_ledger")
    .select("id, delta, note")
    .eq("brief_id", briefId)
    .eq("pilot_id", pilotId)
    .eq("reason", "refund")
    .like("note", `${AUTO_REFUND_NOTE}%`);
  let taken = 0;
  for (const row of data ?? []) {
    const added = await addCredits(supabase, {
      pilotId,
      delta: -(row.delta as number),
      reason: "admin",
      briefId,
      externalRef: `refund-reversed:${row.id as string}`,
      note: "Refund reversed: the client chose this pilot",
    });
    if (added) taken += row.delta as number;
  }
  return taken;
}

/** Requests not hired whose quotes may be due for a refund (sent 14 to 60 days ago). */
export async function briefsDueForRefund(supabase: SupabaseClient, now = Date.now()): Promise<string[]> {
  const from = new Date(Math.max(now - 60 * DAY, Date.parse(RISK_FREE_FROM))).toISOString();
  const until = new Date(now - REFUND_AFTER_DAYS * DAY).toISOString();
  if (from >= until) return [];
  const rows = await selectAll<{ id: string }>((x, y) =>
    supabase
      .from("job_briefs")
      .select("id")
      .neq("client_status", "hired")
      .gte("created_at", from)
      .lt("created_at", until)
      .order("id")
      .range(x, y),
  );
  return rows.map((r) => r.id);
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export interface ReviewResult {
  ok: boolean;
  error?: string;
  /** Credits the pilot earned from this review (0 if it did not qualify). */
  credits?: number;
  pilotId?: string;
}

const digits = (value: string | null | undefined) => String(value ?? "").replace(/\D/g, "").slice(-9);

/**
 * Saves the client's rating of the pilot they chose, and pays the pilot
 * REVIEW_REWARD_CREDITS for 4 or 5 stars, if every safeguard passes:
 *   - only the client whose email is on the request (they are signed in by an
 *     emailed link), only on a request where they chose a pilot, once;
 *   - not before REVIEW_OPENS_AFTER_HOURS after choosing;
 *   - the chosen quote really spent credits;
 *   - the client's email and phone are not the pilot's own;
 *   - at most REVIEW_REWARDS_PER_30_DAYS rewards per pilot in 30 days.
 * The review is saved either way. Earned credits expire after EARNED_CREDIT_EXPIRY_DAYS.
 */
export async function submitReview(
  supabase: SupabaseClient,
  client: { email: string; phone: string | null },
  input: { briefId: string; rating: number; comment: string | null },
): Promise<ReviewResult> {
  const { data: brief, error } = await supabase
    .from("job_briefs")
    .select("id, client_email, client_phone, client_status, hired_bid_id, client_decided_at")
    .eq("id", input.briefId)
    .eq("client_email", client.email)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!brief) return { ok: false, error: "This request was not found." };
  if (brief.client_status !== "hired" || !brief.hired_bid_id) {
    return { ok: false, error: "You can rate a pilot once you have chosen them." };
  }
  const decidedAt = Date.parse(String(brief.client_decided_at ?? ""));
  if (Number.isFinite(decidedAt) && Date.now() - decidedAt < REVIEW_OPENS_AFTER_HOURS * 60 * 60 * 1000) {
    return { ok: false, error: "You can rate your pilot once the job is done. Come back after the job." };
  }

  const { data: bid, error: bidError } = await supabase
    .from("bids")
    .select("id, pilot_id, credits_spent")
    .eq("id", brief.hired_bid_id as string)
    .maybeSingle();
  if (bidError) throw new Error(bidError.message);
  if (!bid) return { ok: false, error: "This quote is no longer available." };
  const pilotId = bid.pilot_id as string;

  const { data: pilot } = await supabase
    .from("pilots")
    .select("id, email, whatsapp_phone")
    .eq("id", pilotId)
    .maybeSingle();

  let noReward: string | null = null;
  if (input.rating < REVIEW_REWARD_MIN_RATING) noReward = "low_rating";
  else if (!((bid.credits_spent as number) > 0)) noReward = "free_quote";
  else if (!pilot) noReward = "pilot_missing";
  else if (String(pilot.email).toLowerCase() === client.email.toLowerCase()) noReward = "same_person";
  else if (
    digits(pilot.whatsapp_phone as string | null).length >= 7 &&
    [client.phone, brief.client_phone as string | null].some((p) => digits(p) === digits(pilot.whatsapp_phone as string | null))
  ) {
    noReward = "same_person";
  } else {
    const { count } = await supabase
      .from("job_reviews")
      .select("brief_id", { count: "exact", head: true })
      .eq("pilot_id", pilotId)
      .gt("credits_awarded", 0)
      .gte("created_at", new Date(Date.now() - 30 * DAY).toISOString());
    if ((count ?? 0) >= REVIEW_REWARDS_PER_30_DAYS) noReward = "monthly_limit";
  }

  // The review row is the lock: a second submit (two tabs) hits the primary key.
  const { error: insertError } = await supabase.from("job_reviews").insert({
    brief_id: brief.id,
    pilot_id: pilotId,
    bid_id: bid.id,
    rating: input.rating,
    comment: input.comment,
    credits_awarded: noReward ? 0 : REVIEW_REWARD_CREDITS,
    no_reward_reason: noReward,
  });
  if (insertError) {
    if (insertError.code === "23505") return { ok: false, error: "You already rated this pilot. Thank you." };
    throw new Error(insertError.message);
  }
  if (noReward) return { ok: true, credits: 0, pilotId };

  await addCredits(supabase, {
    pilotId,
    delta: REVIEW_REWARD_CREDITS,
    reason: "review",
    briefId: brief.id as string,
    externalRef: `review:${brief.id as string}`,
    note: `${input.rating}-star review from the client`,
    expiresAt: earnedCreditExpiry(),
  });
  return { ok: true, credits: REVIEW_REWARD_CREDITS, pilotId };
}

/** Ratings for many requests, for the client dashboard. */
export async function reviewsForBriefs(
  supabase: SupabaseClient,
  briefIds: string[],
): Promise<Map<string, { rating: number; comment: string | null }>> {
  const map = new Map<string, { rating: number; comment: string | null }>();
  if (briefIds.length === 0) return map;
  const { data, error } = await supabase.from("job_reviews").select("brief_id, rating, comment").in("brief_id", briefIds);
  if (error) return map; // Table not there yet: no ratings to show.
  for (const row of data ?? []) {
    map.set(row.brief_id as string, { rating: row.rating as number, comment: (row.comment as string | null) ?? null });
  }
  return map;
}

// ---------------------------------------------------------------------------
// Referrals
// ---------------------------------------------------------------------------

const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function newCode(): string {
  const bytes = randomBytes(8);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

/** The pilot's invite code, made the first time it is asked for. Null if the table is missing. */
export async function referralCodeFor(supabase: SupabaseClient, pilotId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("pilot_referral_codes")
    .select("code")
    .eq("pilot_id", pilotId)
    .maybeSingle();
  if (error) return null;
  if (data?.code) return data.code as string;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const code = newCode();
    const { error: insertError } = await supabase.from("pilot_referral_codes").insert({ code, pilot_id: pilotId });
    if (!insertError) return code;
    if (insertError.code !== "23505") return null;
    // Either the code was taken or another request made this pilot's code: read again.
    const { data: again } = await supabase.from("pilot_referral_codes").select("code").eq("pilot_id", pilotId).maybeSingle();
    if (again?.code) return again.code as string;
  }
  return null;
}

export function referralUrl(code: string): string {
  return absoluteUrl(`/join?ref=${code}`);
}

/**
 * Records who invited a new pilot. Never throws: signup must not fail over it.
 * Ignored when the code is unknown, or the inviter is the same person (same
 * email or phone).
 */
export async function recordReferral(
  supabase: SupabaseClient,
  code: unknown,
  newPilot: { id: string; email: string; whatsapp_phone: string | null },
): Promise<boolean> {
  try {
    const clean = String(code ?? "").trim().toLowerCase();
    if (!REFERRAL_CODE_SHAPE.test(clean)) return false;
    const { data: codeRow } = await supabase
      .from("pilot_referral_codes")
      .select("pilot_id")
      .eq("code", clean)
      .maybeSingle();
    if (!codeRow) return false;
    const referrerId = codeRow.pilot_id as string;
    if (referrerId === newPilot.id) return false;
    const { data: referrer } = await supabase
      .from("pilots")
      .select("email, whatsapp_phone")
      .eq("id", referrerId)
      .maybeSingle();
    if (!referrer) return false;
    if (String(referrer.email).toLowerCase() === newPilot.email.toLowerCase()) return false;
    const theirs = digits(referrer.whatsapp_phone as string | null);
    if (theirs.length >= 7 && theirs === digits(newPilot.whatsapp_phone)) return false;
    const { error } = await supabase
      .from("pilot_referrals")
      .insert({ referred_pilot_id: newPilot.id, referrer_pilot_id: referrerId });
    return !error;
  } catch (error) {
    console.error("[referrals] could not record", error);
    return false;
  }
}

export interface ReferralReward {
  referrerId: string;
  referrerCredits: number;
  newPilotCredits: number;
}

/**
 * Called after any real payment by a pilot (credit pack, Pro, launch deal).
 * On their first payment, pays the pilot who invited them REFERRAL_CREDITS and
 * them REFERRAL_WELCOME_BONUS, once ever, with at most
 * REFERRAL_REWARDS_PER_30_DAYS rewards per inviter in 30 days. Earned credits
 * expire after EARNED_CREDIT_EXPIRY_DAYS. Returns null when nothing was paid.
 */
export async function rewardReferral(supabase: SupabaseClient, paidPilotId: string): Promise<ReferralReward | null> {
  const { data: referral, error } = await supabase
    .from("pilot_referrals")
    .select("referrer_pilot_id, rewarded_at, no_reward_reason")
    .eq("referred_pilot_id", paidPilotId)
    .maybeSingle();
  if (error || !referral || referral.rewarded_at || referral.no_reward_reason) return null;
  const referrerId = referral.referrer_pilot_id as string;
  const now = new Date();

  const { count } = await supabase
    .from("pilot_referrals")
    .select("referred_pilot_id", { count: "exact", head: true })
    .eq("referrer_pilot_id", referrerId)
    .gt("credits_awarded", 0)
    .gte("rewarded_at", new Date(now.getTime() - 30 * DAY).toISOString());
  const overLimit = (count ?? 0) >= REFERRAL_REWARDS_PER_30_DAYS;

  // Claim the reward first, so a retried webhook cannot pay twice.
  const { data: claimed, error: claimError } = await supabase
    .from("pilot_referrals")
    .update({
      rewarded_at: now.toISOString(),
      credits_awarded: overLimit ? 0 : REFERRAL_CREDITS,
      no_reward_reason: overLimit ? "monthly_limit" : null,
    })
    .eq("referred_pilot_id", paidPilotId)
    .is("rewarded_at", null)
    .select("referred_pilot_id");
  if (claimError || !claimed || claimed.length === 0) return null;

  const expiresAt = earnedCreditExpiry(now);
  // The new pilot gets their bonus even when the inviter has hit the limit.
  await addCredits(supabase, {
    pilotId: paidPilotId,
    delta: REFERRAL_WELCOME_BONUS,
    reason: "referral",
    externalRef: `referral-bonus:${paidPilotId}`,
    note: "Bonus for joining with an invite",
    expiresAt,
  });
  if (overLimit) return { referrerId, referrerCredits: 0, newPilotCredits: REFERRAL_WELCOME_BONUS };
  await addCredits(supabase, {
    pilotId: referrerId,
    delta: REFERRAL_CREDITS,
    reason: "referral",
    externalRef: `referral:${paidPilotId}`,
    note: "A pilot you invited joined and made their first payment",
    expiresAt,
  });
  return { referrerId, referrerCredits: REFERRAL_CREDITS, newPilotCredits: REFERRAL_WELCOME_BONUS };
}

// ---------------------------------------------------------------------------
// Pilot desk summary
// ---------------------------------------------------------------------------

export interface RiskFreeSummary {
  refunded: number;
  earnedReviews: number;
  earnedReferrals: number;
  invited: number;
  invitedPaid: number;
}

export async function riskFreeSummary(supabase: SupabaseClient, pilotId: string): Promise<RiskFreeSummary> {
  const rows = await selectAll<{ delta: number; reason: string }>((a, b) =>
    supabase
      .from("credit_ledger")
      .select("id, delta, reason")
      .eq("pilot_id", pilotId)
      .in("reason", ["refund", "review", "referral"])
      .order("id")
      .range(a, b),
  ).catch(() => []);
  const sum = (reason: string) => rows.filter((r) => r.reason === reason).reduce((n, r) => n + r.delta, 0);
  const { data: referrals } = await supabase
    .from("pilot_referrals")
    .select("rewarded_at")
    .eq("referrer_pilot_id", pilotId);
  return {
    refunded: sum("refund"),
    earnedReviews: sum("review"),
    earnedReferrals: sum("referral"),
    invited: referrals?.length ?? 0,
    invitedPaid: (referrals ?? []).filter((r) => r.rewarded_at).length,
  };
}
