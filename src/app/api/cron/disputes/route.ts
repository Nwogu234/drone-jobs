import { NextResponse } from "next/server";
import { sweepOverdue } from "@/lib/disputes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Decides cases where the other side missed the reply deadline. Call daily with CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const decided = await sweepOverdue(5);
  return NextResponse.json({ ok: true, decided });
}
