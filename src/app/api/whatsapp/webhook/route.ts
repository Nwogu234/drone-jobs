import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { setActor } from "@/lib/actor";
import { getServiceClient } from "@/lib/supabase";
import type { Pilot } from "@/lib/types";
import { whatsappDigits } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Meta checks the webhook with WHATSAPP_VERIFY_TOKEN when it is first set up. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (
    expected &&
    url.searchParams.get("hub.mode") === "subscribe" &&
    url.searchParams.get("hub.verify_token") === expected
  ) {
    return new NextResponse(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

function validSignature(payload: string, header: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  // Without the app secret nothing can be verified, so nothing is accepted.
  if (!secret) return false;
  if (!header?.startsWith("sha256=")) return false;
  const given = Buffer.from(header.slice(7), "hex");
  const expected = createHmac("sha256", secret).update(payload).digest();
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const STOP_WORDS = /^\s*(stop|unsubscribe|cancel|stop alerts|end)\s*$/i;
const START_WORDS = /^\s*(start|subscribe|yes|unstop)\s*$/i;

/** Pilots reply STOP to turn WhatsApp job alerts off, and START to turn them back on. */
export async function POST(request: Request) {
  const payload = await request.text();
  if (!validSignature(payload, request.headers.get("x-hub-signature-256"))) {
    return new NextResponse("Bad signature", { status: 401 });
  }
  setActor({ type: "system", name: "WhatsApp reply" });
  try {
    const body = JSON.parse(payload) as {
      entry?: { changes?: { value?: { messages?: { from?: string; text?: { body?: string }; button?: { text?: string } }[] } }[] }[];
    };
    const messages = (body.entry ?? []).flatMap((e) => (e.changes ?? []).flatMap((c) => c.value?.messages ?? []));
    if (messages.length === 0) return NextResponse.json({ ok: true });

    const supabase = getServiceClient();
    const { data } = await supabase.from("pilots").select("id, whatsapp_phone").not("whatsapp_phone", "is", null);
    const pilots = (data ?? []) as Pick<Pilot, "id" | "whatsapp_phone">[];
    for (const message of messages) {
      const text = message.text?.body ?? message.button?.text ?? "";
      const stop = STOP_WORDS.test(text);
      const start = START_WORDS.test(text);
      if (!stop && !start) continue;
      const from = whatsappDigits(message.from);
      // STOP or START applies to every listing that uses this number.
      const ids = pilots.filter((p) => whatsappDigits(p.whatsapp_phone) === from).map((p) => p.id);
      if (ids.length === 0) continue;
      const { error } = await supabase
        .from("pilots")
        .update({ whatsapp_opt_in: start, whatsapp_opt_in_at: start ? new Date().toISOString() : null })
        .in("id", ids);
      if (error) throw new Error(error.message);
    }
  } catch (error) {
    // A STOP that was not saved must be retried, so tell Meta to send it again.
    console.error("[whatsapp] webhook failed", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
