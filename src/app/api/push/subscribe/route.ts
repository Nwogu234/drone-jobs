import { NextResponse } from "next/server";
import { leadLinkIsFresh, pilotFromToken } from "@/lib/bids";
import { readLeadCode } from "@/lib/credits";
import { isPushServiceUrl } from "@/lib/push";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/**
 * Saves a pilot's browser for instant job alerts. The pilot is identified by
 * their private settings link or a job link, the same as everywhere else.
 */
export async function POST(request: Request) {
  if (!rateLimit(`push:${clientIp(request)}`, 20, 10 * 60 * 1000)) return fail("Too many requests.", 429);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Invalid request body.", 400);
  }
  const sub = body.subscription as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined;
  const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : "";
  const p256dh = typeof sub?.keys?.p256dh === "string" ? sub.keys.p256dh : "";
  const auth = typeof sub?.keys?.auth === "string" ? sub.keys.auth : "";
  if (!isPushServiceUrl(endpoint) || endpoint.length > 1000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) {
    return fail("This browser did not give a valid subscription.", 400);
  }

  try {
    const supabase = getServiceClient();
    let pilotId: string | null = null;
    const lead = readLeadCode(body.code);
    if (lead) {
      // A job link only turns on alerts while the job is recent (F14).
      if (!(await leadLinkIsFresh(supabase, lead.briefId))) {
        return fail("This job link is too old. Use your pilot desk link to turn on alerts.", 403);
      }
      pilotId = lead.pilotId;
    }
    else if (typeof body.token === "string") pilotId = (await pilotFromToken(supabase, body.token))?.id ?? null;
    if (!pilotId) return fail("This link has expired.", 401);

    // One row per browser: re-subscribing moves it to this pilot.
    await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
    const { error } = await supabase.from("push_subscriptions").insert({ pilot_id: pilotId, endpoint, p256dh, auth });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ConfigError) return fail("Alerts are not switched on yet.", 503);
    console.error("[push] subscribe failed", error);
    return fail("Could not turn on alerts. Try again.", 500);
  }
}
