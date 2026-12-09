import { NextResponse } from "next/server";
import { jsonDownload, pilotDataExport } from "@/lib/account-settings";
import { pilotFromToken } from "@/lib/bids";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Download my data": a form post from pilot Settings, so the link never shows in a web address. */
export async function POST(request: Request) {
  if (!rateLimit(`pilot-export:${clientIp(request)}`, 5, 10 * 60 * 1000)) {
    return NextResponse.json({ ok: false, error: "Too many downloads. Try again in a few minutes." }, { status: 429 });
  }
  const form = await request.formData().catch(() => null);
  const token = form?.get("token");
  try {
    const supabase = getServiceClient();
    const pilot = typeof token === "string" ? await pilotFromToken(supabase, token) : null;
    if (!pilot) return NextResponse.json({ ok: false, error: "This link has expired." }, { status: 401 });
    const data = await pilotDataExport(supabase, pilot);
    return jsonDownload(data, `hire-a-drone-pilot-data-${new Date().toISOString().slice(0, 10)}.json`);
  } catch (error) {
    console.error("[pilot-export] failed", error);
    return NextResponse.json({ ok: false, error: "Could not make the download. Try again." }, { status: 500 });
  }
}
