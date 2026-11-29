import { NextResponse } from "next/server";
import { MANUAL_RUNS_PER_HOUR } from "@/config/agents";
import { can, getAdminSession } from "@/lib/admin-auth";
import { runManagerAgent } from "@/lib/agents/manager";
import { runWorkerAgent } from "@/lib/agents/worker";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function back(request: Request, query: string) {
  return NextResponse.redirect(new URL(`/admin/agents${query}`, request.url), 303);
}

/** Run an agent now, switch one on or off (Owner only), or resolve a finding. */
export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!can(session, "agents") || !session) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const action = String(form?.get("action") ?? "");
  const agent = String(form?.get("agent") ?? "");
  const supabase = getServiceClient();
  const who = session.role === "lord" ? "Owner" : session.name;

  try {
    if (action === "run" && (agent === "worker" || agent === "manager")) {
      const { count } = await supabase
        .from("agent_actions")
        .select("id", { count: "exact", head: true })
        .eq("agent", agent)
        .eq("kind", "run")
        .like("summary", "Started (run now%")
        .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
      if ((count ?? 0) >= MANUAL_RUNS_PER_HOUR) return back(request, "?error=too-many");
      const trigger = `run now by ${who}`;
      const result =
        agent === "worker" ? await runWorkerAgent(supabase, trigger, 240_000) : await runManagerAgent(supabase, trigger);
      return back(request, result.ran ? `?done=ran-${agent}` : "?error=off");
    }

    if (action === "switch" && (agent === "worker" || agent === "manager")) {
      if (!can(session, "agentSwitch")) return back(request, "?error=owner-only");
      const enabled = String(form?.get("enabled") ?? "") === "1";
      await supabase
        .from("agent_settings")
        .update({ enabled, updated_at: new Date().toISOString(), updated_by: who })
        .eq("agent", agent);
      await supabase.from("agent_actions").insert({
        agent,
        kind: "switch",
        status: "done",
        summary: `${enabled ? "Switched on" : "Switched off"} by ${who}.`,
      });
      return back(request, `?done=${enabled ? "on" : "off"}`);
    }

    if (action === "resolve") {
      const id = String(form?.get("id") ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return back(request, "");
      await supabase
        .from("agent_findings")
        .update({ status: "resolved", resolved_by: who, resolved_at: new Date().toISOString() })
        .eq("id", id);
      return back(request, "?done=resolved#findings");
    }
  } catch (err) {
    console.error("[agents] admin action failed", err);
    return back(request, "?error=setup");
  }
  return back(request, "");
}
