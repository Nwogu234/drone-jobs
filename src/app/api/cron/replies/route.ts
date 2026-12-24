import { NextResponse } from "next/server";
import { checkInstantlyReplies } from "@/lib/replies";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Every 10 minutes: emails the owner about new replies to outreach. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const result = await checkInstantlyReplies(getServiceClient());
  if (result.error) console.error("[replies]", result.error);
  return NextResponse.json({ ok: !result.error, ...result }, { status: result.error ? 500 : 200 });
}
