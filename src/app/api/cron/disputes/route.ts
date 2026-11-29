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
  // Work through every overdue case in small batches, stopping well inside the time limit.
  const started = Date.now();
  let decided = 0;
  for (;;) {
    const batch = await sweepOverdue(5);
    decided += batch;
    if (batch < 5 || Date.now() - started > 200_000) break;
  }
  return NextResponse.json({ ok: true, decided });
}
