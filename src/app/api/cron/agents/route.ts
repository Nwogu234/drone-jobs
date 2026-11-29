import { NextResponse } from "next/server";
import { runManagerAgent } from "@/lib/agents/manager";
import { runWorkerAgent } from "@/lib/agents/worker";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Daily Vercel cron (vercel.json): /api/cron/agents?agent=worker or ?agent=manager. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const agent = new URL(request.url).searchParams.get("agent");
  const supabase = getServiceClient();
  try {
    if (agent === "worker") return NextResponse.json(await runWorkerAgent(supabase, "daily schedule"));
    if (agent === "manager") return NextResponse.json(await runManagerAgent(supabase, "daily schedule"));
    return NextResponse.json({ error: "Unknown agent" }, { status: 400 });
  } catch (err) {
    console.error("[agents] cron failed", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 500 });
  }
}
