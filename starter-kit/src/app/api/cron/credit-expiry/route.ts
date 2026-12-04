import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron-auth";
import { expireCredits } from "@/lib/credits";
import { selectAll } from "@/lib/select-all";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Daily: removes free credits that passed their expiry date unused. */
export async function GET(request: Request) {
  if (!isCronRequest(request)) return new NextResponse("Unauthorized", { status: 401 });
  const supabase = getServiceClient();
  const rows = await selectAll<{ account_id: string }>((from, to) =>
    supabase.from("credit_ledger").select("account_id").not("expires_at", "is", null).lt("expires_at", new Date().toISOString()).order("id").range(from, to),
  );
  let removed = 0;
  for (const accountId of new Set(rows.map((r) => r.account_id))) {
    removed += await expireCredits(supabase, accountId).catch((e) => {
      console.error(`[credit-expiry] ${accountId}`, e);
      return 0;
    });
  }
  return NextResponse.json({ ok: true, removed });
}
