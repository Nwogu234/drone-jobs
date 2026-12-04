import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron-auth";
import { expireCredits } from "@/lib/credits";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Daily: removes free credits that passed their expiry date unused. */
export async function GET(request: Request) {
  if (!isCronRequest(request)) return new NextResponse("Unauthorized", { status: 401 });
  const rows = await sql()`select distinct account_id from credit_ledger where expires_at is not null and expires_at < now()`;
  let removed = 0;
  for (const { account_id: accountId } of rows) {
    removed += await expireCredits(accountId as string).catch((e) => {
      console.error(`[credit-expiry] ${accountId}`, e);
      return 0;
    });
  }
  return NextResponse.json({ ok: true, removed });
}
