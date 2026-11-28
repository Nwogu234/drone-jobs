import { NextResponse } from "next/server";
import { readLeadCode } from "@/lib/credits";
import { startCreditJob } from "@/lib/credit-jobs";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isStripeConfigured } from "@/lib/stripe";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import type { JobBrief, Pilot } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** A pilot who quoted on a job turns it into credits: the client gets a payment link. */
export async function POST(request: Request) {
  if (!rateLimit(`credit-job:${clientIp(request)}`, 10, 10 * 60 * 1000)) return fail("Too many requests.", 429);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const lead = readLeadCode(body?.code);
  if (!lead) return fail("This job link is not valid.", 401);
  const amount = Math.round(Number(String(body?.amount ?? "").replace(/[^\d.]/g, "")));
  if (!Number.isFinite(amount) || amount < 10 || amount > 1_000_000_000) return fail("Enter the price you agreed with the client.", 400);
  if (!isStripeConfigured()) return fail("Card payments are being switched on. This option opens soon.", 503);

  try {
    const supabase = getServiceClient();
    const [{ data: briefRow }, { data: pilotRow }, { data: bid }] = await Promise.all([
      supabase.from("job_briefs").select("*").eq("id", lead.briefId).maybeSingle(),
      supabase.from("pilots").select("*").eq("id", lead.pilotId).maybeSingle(),
      supabase.from("bids").select("id").eq("brief_id", lead.briefId).eq("pilot_id", lead.pilotId).maybeSingle(),
    ]);
    if (!briefRow || !pilotRow) return fail("This job is no longer available.", 404);
    if (!bid) return fail("Quote on the job first.", 400);
    const brief = briefRow as JobBrief;
    if (brief.credit_job_pilot_id && brief.credit_job_status !== "cancelled") {
      return fail("This job is already set up for credits.", 409);
    }
    const { credits } = await startCreditJob(supabase, brief, pilotRow as Pilot, "collect", amount);
    return NextResponse.json({ ok: true, credits });
  } catch (error) {
    if (error instanceof ConfigError) return fail("Not switched on yet.", 503);
    console.error("[credit-job] failed", error);
    return fail("Could not send the payment link. Try again.", 500);
  }
}
