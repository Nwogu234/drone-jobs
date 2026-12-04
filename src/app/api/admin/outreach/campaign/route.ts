import { NextResponse } from "next/server";
import { LEGAL, operatorLine } from "@/config/legal";
import { SITE } from "@/config/site";
import { requireAdmin } from "@/lib/admin-auth";
import { pauseClaimCampaign, startClaimCampaign } from "@/lib/instantly";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Owner only. "start" fills the footer address, sets the daily cap and first
 * sending day, and switches the claim campaign on; "pause" stops it.
 */
export async function POST(request: Request) {
  if (!(await requireAdmin("settings"))) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const action = String(form?.get("action") ?? "");
  const back = (params: Record<string, string>) =>
    NextResponse.redirect(new URL(`/admin/outreach?${new URLSearchParams(params)}`, request.url), 303);
  try {
    if (action === "pause") {
      await pauseClaimCampaign();
      return back({ campaign: "paused" });
    }
    if (action !== "start") return back({ error: "Unknown action" });
    const startDate = String(form?.get("start_date") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return back({ error: "Pick a start date" });
    const perMailbox = Math.min(Math.max(Number(form?.get("per_mailbox")) || 10, 1), 30);
    await startClaimCampaign({
      address: `${operatorLine(SITE.name)}. ${LEGAL.address}`,
      perMailbox,
      startDate,
    });
    return back({ campaign: `started:${startDate}:${perMailbox}` });
  } catch (error) {
    return back({ error: error instanceof Error ? error.message : "Instantly request failed" });
  }
}
