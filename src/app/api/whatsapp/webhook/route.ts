import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import { handleInbound } from "@/lib/whatsapp-bot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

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

interface WebhookMessage {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
  button?: { text?: string; payload?: string };
  interactive?: { button_reply?: { id?: string; title?: string }; list_reply?: { id?: string; title?: string } };
}

/**
 * Messages people send to our WhatsApp number. The bot (src/lib/whatsapp-bot.ts)
 * handles STOP/START, tips, the menu and questions. Delivery receipts are ignored.
 */
export async function POST(request: Request) {
  const payload = await request.text();
  if (!validSignature(payload, request.headers.get("x-hub-signature-256"))) {
    return new NextResponse("Bad signature", { status: 401 });
  }
  try {
    const body = JSON.parse(payload) as {
      entry?: { changes?: { value?: { messages?: WebhookMessage[] } }[] }[];
    };
    const messages = (body.entry ?? []).flatMap((e) => (e.changes ?? []).flatMap((c) => c.value?.messages ?? []));
    if (messages.length === 0) return NextResponse.json({ ok: true });

    const supabase = getServiceClient();
    for (const message of messages) {
      if (!message.from) continue;
      // Meta can deliver the same message twice: handle each one once.
      const key = message.id ? `wa-in:${message.id}` : null;
      if (key) {
        const { error } = await supabase.from("sent_notices").insert({ key });
        if (error?.code === "23505") continue;
      }
      try {
        await handleMessage(supabase, message);
      } catch (error) {
        // Let Meta's retry through.
        if (key) await supabase.from("sent_notices").delete().eq("key", key);
        throw error;
      }
    }
  } catch (error) {
    // A STOP that was not saved must be retried, so tell Meta to send it again.
    console.error("[whatsapp] webhook failed", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

async function handleMessage(supabase: ReturnType<typeof getServiceClient>, message: WebhookMessage): Promise<void> {
  if (!message.from) return;
  const tapped = message.interactive?.list_reply ?? message.interactive?.button_reply;
  const text = message.text?.body ?? message.button?.text ?? tapped?.title ?? "";
  const choice = tapped?.id ?? message.button?.payload ?? message.button?.text;
  // A photo, voice note or sticker has no text: the bot shows the menu.
  await handleInbound(supabase, { id: message.id, from: message.from, text, choice });
}
