import { NextResponse } from "next/server";
import { RunLog } from "@/lib/agents/store";
import { requireAdmin } from "@/lib/admin-auth";
import { getJobCalls, usCampaignId } from "@/lib/outreach-db";
import { getAutopilot, pauseAllOutreach, runOutreachAutopilot, setAutopilot } from "@/lib/outreach-autopilot";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Owner only. The outreach autopilot switch:
 *   on    the Worker AI runs the campaigns every morning from the chosen day
 *         (and runs once now if that day has come)
 *   pause kill-switch: both Instantly campaigns pause now and the autopilot
 *         stays off until switched on again
 */
export async function POST(request: Request) {
  const session = await requireAdmin("settings");
  if (!session) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const action = String(form?.get("action") ?? "");
  const back = (params: Record<string, string>) =>
    NextResponse.redirect(new URL(`/admin/outreach?${new URLSearchParams(params)}`, request.url), 303);
  const supabase = getServiceClient();
  try {
    if (action === "pause") {
      const current = await getAutopilot(supabase);
      await setAutopilot(supabase, { ...current, mode: "off", reason: "Paused by the owner" });
      const problems = await pauseAllOutreach([await usCampaignId(supabase), (await getJobCalls(supabase)).campaignId]);
      return back(problems.length ? { error: `Autopilot off, but Instantly said: ${problems.join("; ")}` } : { campaign: "paused" });
    }
    if (action !== "on") return back({ error: "Unknown action" });
    const from = String(form?.get("from") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return back({ error: "Pick the first sending day" });
    await setAutopilot(supabase, { mode: "on", from });
    const log = new RunLog(supabase, "worker");
    await log.add("run", "done", `Outreach autopilot switched on by the owner, first sending day ${from}.`);
    await runOutreachAutopilot(supabase, log);
    return back({ campaign: `on:${from}` });
  } catch (error) {
    return back({ error: error instanceof Error ? error.message : "Instantly request failed" });
  }
}
