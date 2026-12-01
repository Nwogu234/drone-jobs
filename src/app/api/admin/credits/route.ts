import { NextResponse } from "next/server";
import { isDispatchAdmin, isLordAdmin } from "@/lib/admin-auth";
import { addCredits, refundBrief } from "@/lib/credits";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/** Admin: refund credits spent on a fake lead, or gift credits to a pilot. */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const action = String(form?.get("action") ?? "");
  const anchor = action === "refund" ? "#briefs" : "#pilots";
  const back = NextResponse.redirect(new URL(`/admin${anchor}`, request.url), 303);
  if (!(await isDispatchAdmin())) return back;
  try {
    const supabase = getServiceClient();
    if (action === "refund") {
      const briefId = String(form?.get("brief_id") ?? "");
      if (UUID.test(briefId)) await refundBrief(supabase, briefId);
    }
    // Giving credits away is money: owner only. Refunds are open to Management.
    if (action === "gift" && isLordAdmin()) {
      const pilotId = String(form?.get("pilot_id") ?? "");
      const amount = Math.round(Number(form?.get("amount")));
      if (UUID.test(pilotId) && Number.isFinite(amount) && amount !== 0 && Math.abs(amount) <= 1000) {
        const requestId = String(form?.get("request_id") ?? "");
        // Without a valid request id (an old page), refuse rather than risk adding twice.
        if (UUID.test(requestId)) {
          await addCredits(supabase, {
            pilotId,
            delta: amount,
            reason: "admin",
            externalRef: `admin:${requestId}`,
            note: "Added by admin",
          });
        }
      }
    }
  } catch (error) {
    console.error("[admin] credits action failed", error);
  }
  return back;
}
