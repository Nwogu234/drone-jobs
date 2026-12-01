import { NextResponse } from "next/server";
import { isLordAdmin } from "@/lib/admin-auth";
import { addCredits } from "@/lib/credits";
import { jobCreditExpiry, parseMoney } from "@/config/credits";
import { offerFreeJob, startCreditJob } from "@/lib/credit-jobs";
import { isStripeConfigured } from "@/lib/stripe";
import { getServiceClient } from "@/lib/supabase";
import type { JobBrief, Pilot } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Admin, Job for credits:
 *   start   collect payment for a pilot's job (needs Stripe), or ask for a free redo
 *   offer_free  offer the job to its pilots free for credits; first to take it gets it
 *   done    a free redo or free job was done: the pilot gets their credits
 *   cancel  stop it (credits already given stay given)
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const get = (key: string) => String(form?.get(key) ?? "");
  const back = NextResponse.redirect(new URL("/admin#briefs", request.url), 303);
  // Job for credits moves money and credits: owner only.
  if (!isLordAdmin()) return back;
  const briefId = get("brief_id");
  if (!UUID.test(briefId)) return back;

  try {
    const supabase = getServiceClient();
    const { data: briefRow } = await supabase.from("job_briefs").select("*").eq("id", briefId).maybeSingle();
    if (!briefRow) return back;
    const brief = briefRow as JobBrief;
    const action = get("action");

    if (action === "start") {
      const pilotId = get("pilot_id");
      const kind = get("kind") === "redo" ? "redo" : "collect";
      const amount = parseMoney(get("amount"));
      if (!UUID.test(pilotId) || amount === null) return back;
      if (kind === "collect" && !isStripeConfigured()) return back;
      const { data: pilotRow } = await supabase.from("pilots").select("*").eq("id", pilotId).maybeSingle();
      if (pilotRow) await startCreditJob(supabase, brief, pilotRow as Pilot, kind, amount);
    }

    if (action === "offer_free") {
      const amount = parseMoney(get("amount"));
      if (amount !== null) await offerFreeJob(supabase, brief, amount);
    }

    if (
      action === "done" &&
      (brief.credit_job_kind === "redo" || brief.credit_job_kind === "free") &&
      brief.credit_job_status === "assigned" &&
      brief.credit_job_pilot_id
    ) {
      // Credits first (the reference makes a repeat harmless), then the status, so a failed
      // credit write leaves the job "assigned" and the owner can press Done again.
      if ((brief.credit_job_credits ?? 0) > 0) {
        await addCredits(supabase, {
          pilotId: brief.credit_job_pilot_id,
          delta: brief.credit_job_credits ?? 0,
          reason: "job",
          briefId,
          externalRef: `${brief.credit_job_kind}:${briefId}`,
          note: brief.credit_job_kind === "free" ? "Free job for credits done" : "Free redo done",
          expiresAt: jobCreditExpiry(),
        });
      }
      await supabase
        .from("job_briefs")
        .update({ credit_job_status: "done" })
        .eq("id", briefId)
        .eq("credit_job_status", "assigned");
    }

    if (action === "cancel") {
      await supabase.from("job_briefs").update({ credit_job_status: "cancelled" }).eq("id", briefId);
    }
  } catch (error) {
    console.error("[admin-credit-job] failed", error);
  }
  return back;
}
