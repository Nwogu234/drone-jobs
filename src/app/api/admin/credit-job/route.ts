import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { addCredits } from "@/lib/credits";
import { jobCreditExpiry } from "@/config/credits";
import { startCreditJob } from "@/lib/credit-jobs";
import { isStripeConfigured } from "@/lib/stripe";
import { getServiceClient } from "@/lib/supabase";
import type { JobBrief, Pilot } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Admin, Job for credits:
 *   start   collect payment for a pilot's job (needs Stripe), or ask for a free redo
 *   done    a free redo was done: the pilot gets their credits
 *   cancel  stop it (credits already given stay given)
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const get = (key: string) => String(form?.get(key) ?? "");
  const back = NextResponse.redirect(new URL("/admin#briefs", request.url), 303);
  if (!isAdminAuthenticated()) return back;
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
      const amount = Math.round(Number(get("amount")));
      if (!UUID.test(pilotId) || !(amount > 0)) return back;
      if (kind === "collect" && !isStripeConfigured()) return back;
      const { data: pilotRow } = await supabase.from("pilots").select("*").eq("id", pilotId).maybeSingle();
      if (pilotRow) await startCreditJob(supabase, brief, pilotRow as Pilot, kind, amount);
    }

    if (action === "done" && brief.credit_job_kind === "redo" && brief.credit_job_pilot_id) {
      await supabase.from("job_briefs").update({ credit_job_status: "done" }).eq("id", briefId);
      if ((brief.credit_job_credits ?? 0) > 0) {
        await addCredits(supabase, {
          pilotId: brief.credit_job_pilot_id,
          delta: brief.credit_job_credits ?? 0,
          reason: "job",
          briefId,
          externalRef: `redo:${briefId}`,
          note: "Free redo done",
          expiresAt: jobCreditExpiry(),
        });
      }
    }

    if (action === "cancel") {
      await supabase.from("job_briefs").update({ credit_job_status: "cancelled" }).eq("id", briefId);
    }
  } catch (error) {
    console.error("[admin-credit-job] failed", error);
  }
  return back;
}
