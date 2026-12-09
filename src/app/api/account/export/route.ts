import { NextResponse } from "next/server";
import { clientDataExport, jsonDownload } from "@/lib/account-settings";
import { currentClient, isSameOrigin } from "@/lib/client-accounts";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Download my data" for a signed-in client. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ ok: false }, { status: 403 });
  if (!rateLimit(`client-export:${clientIp(request)}`, 5, 10 * 60 * 1000)) {
    return NextResponse.json({ ok: false, error: "Too many downloads. Try again in a few minutes." }, { status: 429 });
  }
  try {
    const supabase = getServiceClient();
    const me = await currentClient(supabase);
    if (!me) return NextResponse.redirect(new URL("/account", request.url), 303);
    const data = await clientDataExport(supabase, me as unknown as { id: string; email: string } & Record<string, unknown>);
    return jsonDownload(data, `hire-a-drone-my-data-${new Date().toISOString().slice(0, 10)}.json`);
  } catch (error) {
    console.error("[client-export] failed", error);
    return NextResponse.json({ ok: false, error: "Could not make the download. Try again." }, { status: 500 });
  }
}
