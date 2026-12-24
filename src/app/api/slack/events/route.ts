import { NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import { type SlackEnvelope, answerSlackMessage, shouldHandle, validSlackSignature } from "@/lib/slack-replier";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Slack posts every message in Claude Live's channels here. It wants an answer within 3 seconds, so the work runs after it. */
export async function POST(request: Request) {
  const body = await request.text();
  let envelope: SlackEnvelope;
  try {
    envelope = JSON.parse(body) as SlackEnvelope;
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }
  // Slack checks the address while the app is being created, before its signing secret can be saved here.
  if (envelope?.type === "url_verification") {
    return NextResponse.json({ challenge: String(envelope.challenge ?? "").slice(0, 200) });
  }
  if (!validSlackSignature(body, request.headers.get("x-slack-request-timestamp"), request.headers.get("x-slack-signature"))) {
    return new NextResponse("Bad signature", { status: 401 });
  }
  if (process.env.SLACK_BOT_TOKEN && shouldHandle(envelope)) waitUntil(answerSlackMessage(envelope));
  return NextResponse.json({ ok: true });
}
