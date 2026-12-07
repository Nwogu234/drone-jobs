import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import { sendDueTips } from "@/lib/whatsapp-bot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Runs once a day (vercel.json). Sends each pilot who said yes to WhatsApp
 * tips their next feature tip, at most one a week: free when they wrote to us
 * in the last 24 hours, otherwise as a paid template within the monthly cap
 * (WHATSAPP_TIPS_PER_MONTH, default 100).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await sendDueTips(getServiceClient());
  return NextResponse.json({ ok: true, ...result });
}
