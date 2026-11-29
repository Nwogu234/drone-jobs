import { NextResponse } from "next/server";
import { claimFreeJob } from "@/lib/credit-jobs";
import { readLeadCode } from "@/lib/credits";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import type { JobBrief, Pilot } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** A pilot takes a job offered free for credits. First one wins. */
export async function POST(request: Request) {
  if (!rateLimit(`free-job:${clientIp(request)}`, 10, 10 * 60 * 1000)) return fail("Too many requests.", 429);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const lead = readLeadCode(body?.code);
  if (!lead) return fail("This job link is not valid.", 401);
  try {
    const supabase = getServiceClient();
    const [{ data: briefRow }, { data: pilotRow }] = await Promise.all([
      supabase.from("job_briefs").select("*").eq("id", lead.briefId).maybeSingle(),
      supabase.from("pilots").select("*").eq("id", lead.pilotId).maybeSingle(),
    ]);
    if (!briefRow || !pilotRow) return fail("This job is no longer available.", 404);
    const brief = briefRow as JobBrief;
    const paused = (pilotRow as { is_verified?: boolean | null; suspended_at?: string | null });
    if (paused.is_verified === false || paused.suspended_at) {
      return fail("Your listing is paused, so you cannot take jobs right now.", 403);
    }
    if (brief.credit_job_kind !== "free" || brief.credit_job_status !== "open") {
      return fail("Another pilot already took this job.", 409);
    }
    const taken = await claimFreeJob(supabase, brief, pilotRow as Pilot);
    if (!taken) return fail("Another pilot already took this job.", 409);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ConfigError) return fail("Not set up yet.", 503);
    console.error("[free-job] failed", error);
    return fail("Something went wrong. Try again.", 500);
  }
}
