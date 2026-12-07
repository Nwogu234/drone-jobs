import { NextResponse } from "next/server";
import { pilotFromToken } from "@/lib/bids";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import { normalizePhone } from "@/lib/validation";
import { onWhatsAppOptIn } from "@/lib/whatsapp-bot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Turns WhatsApp job alerts on or off from the pilot's settings page. */
export async function POST(request: Request) {
  if (!rateLimit(`pilot-wa:${clientIp(request)}`, 20, 10 * 60 * 1000)) return fail("Too many requests.", 429);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Invalid request body.", 400);
  }
  try {
    const supabase = getServiceClient();
    const pilot = typeof body.token === "string" ? await pilotFromToken(supabase, body.token) : null;
    if (!pilot) return fail("This link has expired.", 401);
    const on = body.on === true;
    const phone = typeof body.phone === "string" && body.phone.trim() ? normalizePhone(body.phone) : pilot.whatsapp_phone;
    if (on && !phone) return fail("Enter your WhatsApp number with the country code.", 400);
    const update: Record<string, unknown> = {
      ...(phone && phone !== pilot.whatsapp_phone ? { whatsapp_phone: phone } : {}),
      whatsapp_opt_in: on,
      whatsapp_opt_in_at: on ? new Date().toISOString() : null,
    };
    const { error } = await supabase.from("pilots").update(update).eq("id", pilot.id);
    if (error) throw new Error(error.message);
    // Tips need job alerts on and their own yes. Welcome message only when alerts were just switched on.
    await onWhatsAppOptIn(
      supabase,
      { ...pilot, whatsapp_phone: phone || null },
      { alertsTurnedOn: on && !pilot.whatsapp_opt_in, tips: on && body.tips === true },
    );
    return NextResponse.json({ ok: true, on });
  } catch (error) {
    if (error instanceof ConfigError) return fail("Not switched on yet.", 503);
    console.error("[pilot-wa] failed", error);
    return fail("Could not save. Try again.", 500);
  }
}
