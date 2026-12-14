import { NextResponse } from "next/server";
import { timingSafeEqual, createHash } from "crypto";
import { RADAR_AUTO_SCAN_MINUTES } from "@/config/radar";
import { sendMuseLeadsSafely } from "@/lib/radar/muse";
import { runScan } from "@/lib/radar/scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function same(a: string, b: string): boolean {
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(hash(a), hash(b));
}

/** Scheduled scan (Vercel Cron, see vercel.json). Needs CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || !same(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  try {
    const result = await runScan("schedule", RADAR_AUTO_SCAN_MINUTES - 5);
    // Then email new high-confidence leads to Muse (does nothing while RADAR_MUSE_EMAIL is unset).
    const muse = await sendMuseLeadsSafely();
    return NextResponse.json({ ...result, muse });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Scan failed" }, { status: 500 });
  }
}
