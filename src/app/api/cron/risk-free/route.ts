import { clientEmailChoices } from "@/lib/account-settings";
import { NextResponse } from "next/server";
import { DECISION_NUDGE_DAYS, REFUND_AFTER_DAYS, REVIEW_REQUEST_DAYS, RISK_FREE_FROM } from "@/config/credits";
import { dashboardLinkFor } from "@/lib/client-accounts";
import {
  clientDecisionNudgeEmail,
  clientReviewRequestEmail,
  pilotCreditsRefundedEmail,
  sendEmail,
} from "@/lib/email";
import { briefsDueForRefund, refundQuotesForBrief } from "@/lib/risk-free";
import { getServiceClient } from "@/lib/supabase";
import type { JobBrief, Pilot } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const DAY = 24 * 60 * 60 * 1000;
type Db = ReturnType<typeof getServiceClient>;

/** Records that a notice is going out. False if it was already sent. Missing table: send anyway. */
async function claimNotice(supabase: Db, key: string): Promise<boolean> {
  const { error } = await supabase.from("sent_notices").insert({ key });
  if (!error) return true;
  if (error.code === "23505") return false;
  console.error("[risk-free] sent_notices unavailable, sending without the check", error.message);
  return true;
}

const iso = (ms: number) => new Date(ms).toISOString();
const notBefore = (ms: number) => iso(Math.max(ms, Date.parse(RISK_FREE_FROM)));

/**
 * Runs once a day (vercel.json). Low-risk quoting:
 *   1. Asks clients who have quotes but no decision after 7 days to choose or close.
 *   2. 14 days after a quote, if the client hired nobody, gives the pilot half the credits back.
 *   3. Asks clients who chose a pilot 5 days ago to rate them (good ratings earn the pilot credits).
 * Every step is safe to run twice.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = getServiceClient();
  const now = Date.now();
  const result = { nudges: 0, refundedJobs: 0, refundedQuotes: 0, reviewRequests: 0, errors: 0 };

  // 1. "Did you choose a pilot?" once, between day 7 and day 14.
  const { data: nudgeRows, error: nudgeError } = await supabase
    .from("job_briefs")
    .select("*")
    .eq("client_status", "open")
    .gte("created_at", notBefore(now - REFUND_AFTER_DAYS * DAY))
    .lt("created_at", iso(now - DECISION_NUDGE_DAYS * DAY))
    .limit(500);
  if (nudgeError) {
    console.error("[risk-free] client decision columns missing?", nudgeError.message);
    return NextResponse.json({ error: "Client accounts SQL not run" }, { status: 503 });
  }
  for (const brief of (nudgeRows ?? []) as JobBrief[]) {
    try {
      const { count } = await supabase.from("bids").select("id", { count: "exact", head: true }).eq("brief_id", brief.id);
      if (!count) continue;
      if (!(await clientEmailChoices(supabase, brief.client_email)).reminders) continue;
      if (!(await claimNotice(supabase, `decision-nudge:${brief.id}`))) continue;
      const outcome = await sendEmail(clientDecisionNudgeEmail(brief, count, await dashboardLinkFor(supabase, brief.client_email)));
      if (outcome.ok) result.nudges += 1;
    } catch (error) {
      result.errors += 1;
      console.error("[risk-free] nudge failed", brief.id, error);
    }
  }

  // 2. Nobody hired 14 days after a quote: half the credits back.
  const pilotCache = new Map<string, Pick<Pilot, "email" | "contact_name"> | null>();
  async function pilotFor(id: string) {
    if (!pilotCache.has(id)) {
      const { data } = await supabase.from("pilots").select("email, contact_name").eq("id", id).maybeSingle();
      pilotCache.set(id, (data as Pick<Pilot, "email" | "contact_name"> | null) ?? null);
    }
    return pilotCache.get(id) ?? null;
  }
  let dueIds: string[] = [];
  try {
    dueIds = await briefsDueForRefund(supabase, now);
  } catch (error) {
    result.errors += 1;
    console.error("[risk-free] could not list jobs due for refund", error);
  }
  for (const briefId of dueIds) {
    try {
      const refunds = await refundQuotesForBrief(supabase, briefId, now);
      if (refunds.length === 0) continue;
      result.refundedJobs += 1;
      result.refundedQuotes += refunds.length;
      const { data: brief } = await supabase.from("job_briefs").select("*").eq("id", briefId).maybeSingle();
      if (!brief) continue;
      for (const refund of refunds) {
        const pilot = await pilotFor(refund.pilotId);
        if (pilot) await sendEmail(pilotCreditsRefundedEmail(brief as JobBrief, pilot, refund.credits, REFUND_AFTER_DAYS));
      }
    } catch (error) {
      result.errors += 1;
      console.error("[risk-free] refund failed", briefId, error);
    }
  }

  // 3. "How did your pilot do?" once, from day 5 after choosing (up to day 30).
  const { data: hiredRows } = await supabase
    .from("job_briefs")
    .select("*")
    .eq("client_status", "hired")
    .gte("client_decided_at", notBefore(now - 30 * DAY))
    .lt("client_decided_at", iso(now - REVIEW_REQUEST_DAYS * DAY))
    .limit(500);
  for (const brief of (hiredRows ?? []) as (JobBrief & { hired_bid_id: string | null })[]) {
    try {
      if (!brief.hired_bid_id) continue;
      const { data: review, error: reviewError } = await supabase
        .from("job_reviews")
        .select("brief_id")
        .eq("brief_id", brief.id)
        .maybeSingle();
      if (reviewError) break; // Reviews table not there yet.
      if (review) continue;
      const { data: bid } = await supabase.from("bids").select("pilot_id").eq("id", brief.hired_bid_id).maybeSingle();
      if (!bid) continue;
      const { data: pilot } = await supabase.from("pilots").select("business_name").eq("id", bid.pilot_id).maybeSingle();
      if (!pilot) continue;
      if (!(await clientEmailChoices(supabase, brief.client_email)).reminders) continue;
      if (!(await claimNotice(supabase, `review-request:${brief.id}`))) continue;
      const outcome = await sendEmail(
        clientReviewRequestEmail(brief, pilot.business_name as string, await dashboardLinkFor(supabase, brief.client_email)),
      );
      if (outcome.ok) result.reviewRequests += 1;
    } catch (error) {
      result.errors += 1;
      console.error("[risk-free] review request failed", brief.id, error);
    }
  }

  return NextResponse.json(result);
}
