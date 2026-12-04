import { NextResponse } from "next/server";
import { advanceRadar } from "@/lib/backlink-radar";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily Vercel cron (vercel.json). Starts a Backlink Radar run once a week and,
 * on the days in between, collects the Apify results of a run in progress.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    const report = await advanceRadar(getServiceClient(), { waitSecs: 20 });
    console.log("[backlinks]", JSON.stringify(report));
    return NextResponse.json({ ok: true, ...report });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[backlinks]", message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
