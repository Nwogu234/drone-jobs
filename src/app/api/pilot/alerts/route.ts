import { NextResponse } from "next/server";
import { verifyAlertsOff } from "@/lib/alert-optout";
import { pilotFromToken } from "@/lib/bids";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function setAlertsOff(pilotId: string, off: boolean): Promise<boolean> {
  const { error } = await getServiceClient()
    .from("pilots")
    .update({ email_alerts_off_at: off ? new Date().toISOString() : null })
    .eq("id", pilotId);
  if (error) console.error("[alerts-optout] could not save", error.message);
  return !error;
}

/** The "stop these emails" link in a job alert: switches alert emails off straight away. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const pilotId = url.searchParams.get("p");
  const ok = verifyAlertsOff(pilotId, url.searchParams.get("s")) && (await setAlertsOff(pilotId as string, true));
  return NextResponse.redirect(new URL(`/pilot/alerts?state=${ok ? "off" : "invalid"}`, request.url), 303);
}

/**
 * Two uses: mail apps' one-click unsubscribe (RFC 8058, with p and s in the
 * address), and the pilot desk's switch (JSON with the desk token and on/off).
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const pilotId = url.searchParams.get("p");
  if (pilotId) {
    const ok = verifyAlertsOff(pilotId, url.searchParams.get("s")) && (await setAlertsOff(pilotId, true));
    return new NextResponse(null, { status: ok ? 200 : 400 });
  }
  if (!rateLimit(`alerts-toggle:${clientIp(request)}`, 30, 10 * 60 * 1000)) {
    return NextResponse.json({ ok: false, error: "Too many requests." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { token?: unknown; on?: unknown } | null;
  const pilot = typeof body?.token === "string" ? await pilotFromToken(getServiceClient(), body.token).catch(() => null) : null;
  if (!pilot) return NextResponse.json({ ok: false, error: "This link has expired." }, { status: 401 });
  const ok = await setAlertsOff(pilot.id, body?.on !== true);
  return ok
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ ok: false, error: "Could not save. Try again." }, { status: 500 });
}
