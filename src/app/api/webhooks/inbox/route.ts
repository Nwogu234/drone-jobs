import { NextResponse } from "next/server";
import { type InboxEvent, fromInbox, handleReply, validInboxSignature } from "@/lib/replies";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Resend calls this when an email reaches dispatch@. Needs RESEND_INBOX_WEBHOOK_SECRET. */
export async function POST(request: Request) {
  const body = await request.text();
  if (!validInboxSignature(body, request.headers)) return new NextResponse("Bad signature", { status: 401 });
  try {
    const reply = fromInbox(JSON.parse(body) as InboxEvent);
    const alerted = reply ? await handleReply(getServiceClient(), reply) : false;
    return NextResponse.json({ ok: true, alerted });
  } catch (error) {
    // An error answer makes Resend try again later.
    console.error("[inbox] failed", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
