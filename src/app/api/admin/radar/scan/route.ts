import { NextResponse } from "next/server";
import { RADAR_AUTO_SCAN_MINUTES, RADAR_MANUAL_SCAN_MINUTES } from "@/config/radar";
import { requireAdmin } from "@/lib/admin-auth";
import { sendMuseLeadsSafely } from "@/lib/radar/muse";
import { runScan } from "@/lib/radar/scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** "Scan now" on the Job Radar page, and the quiet scan when the page is opened. */
export async function POST(request: Request) {
  const session = await requireAdmin("radar");
  if (!session) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { auto?: boolean };
  try {
    const result = body.auto
      ? await runScan("page-open", RADAR_AUTO_SCAN_MINUTES)
      : await runScan(`button:${session.userId ?? "lord"}`, RADAR_MANUAL_SCAN_MINUTES);
    // New High leads go to Muse straight away instead of waiting for the daily run.
    const muse = result.skipped ? null : await sendMuseLeadsSafely(4);
    return NextResponse.json({ ...result, muse });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Scan failed" }, { status: 500 });
  }
}
