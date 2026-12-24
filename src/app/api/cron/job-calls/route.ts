import { NextResponse } from "next/server";
import { runJobCalls } from "@/lib/job-calls";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Emails pilots about found jobs near them, three times a day. Does nothing until the owner switches it on. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  try {
    const result = await runJobCalls(getServiceClient());
    if (result.problems.length) console.error("[job-calls]", result.problems.join("; "));
    return NextResponse.json({ ok: result.problems.length === 0, ...result });
  } catch (error) {
    console.error("[job-calls] failed", error);
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Failed" }, { status: 500 });
  }
}
