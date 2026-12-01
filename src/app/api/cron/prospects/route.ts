import { NextResponse } from "next/server";
import { retryInstantlyBlocks } from "@/lib/instantly";
import { runFinder } from "@/lib/prospect-finder";
import { purgeStaleProspects } from "@/lib/outreach-db";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Daily Vercel cron (vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>". */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const supabase = getServiceClient();
  const purged = await purgeStaleProspects(supabase).catch(() => 0);
  const blocks = await retryInstantlyBlocks().catch(() => ({ done: 0, waiting: 0 }));
  const report = await runFinder(supabase);
  console.log("[finder]", JSON.stringify({ ...report, purged, blocks }));
  return NextResponse.json({ ok: true, purged, blocks, ...report });
}
