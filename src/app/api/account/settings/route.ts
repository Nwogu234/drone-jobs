import { NextResponse } from "next/server";
import { cancelAccountClosure, requestAccountClosure } from "@/lib/account-settings";
import { CLIENT_COOKIE, currentClient, isSameOrigin } from "@/lib/client-accounts";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import { cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

/** Client Settings: email choices, sign out everywhere, close the account. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Not allowed.", 403);
  if (!rateLimit(`client-settings:${clientIp(request)}`, 30, 10 * 60 * 1000)) {
    return fail("Too many changes. Wait a few minutes and try again.", 429);
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Invalid request body.");
  try {
    const supabase = getServiceClient();
    const me = await currentClient(supabase);
    if (!me) return fail("Please sign in again.", 401);

    switch (body.action) {
      case "emails": {
        const now = new Date().toISOString();
        const update: Record<string, string | null> = {};
        if (typeof body.quotes === "boolean") update.quote_emails_off_at = body.quotes ? null : now;
        if (typeof body.reminders === "boolean") update.reminder_emails_off_at = body.reminders ? null : now;
        if (Object.keys(update).length === 0) return fail("Nothing to change.");
        const { error } = await supabase.from("client_accounts").update(update).eq("id", me.id);
        if (error) {
          console.error("[client-settings] emails failed", error.message);
          return fail("Email choices switch on shortly. Nothing was changed.", 503);
        }
        return NextResponse.json({ ok: true });
      }
      case "signout-all": {
        const { error } = await supabase
          .from("client_accounts")
          .update({ session_version: me.session_version + 1 })
          .eq("id", me.id);
        if (error) throw new Error(error.message);
        const response = NextResponse.json({ ok: true });
        response.cookies.set(CLIENT_COOKIE, "", { path: "/", maxAge: 0 });
        return response;
      }
      case "close": {
        const result = await requestAccountClosure(supabase, {
          type: "client",
          accountId: me.id,
          email: me.email,
          name: me.name,
          reason: cleanString(body.reason, 500),
        });
        return result.ok ? NextResponse.json({ ok: true }) : fail(result.error, 503);
      }
      case "cancel-close": {
        const ok = await cancelAccountClosure(supabase, "client", me.id);
        return ok ? NextResponse.json({ ok: true }) : fail("Could not save. Try again.", 500);
      }
      default:
        return fail("Unknown action.");
    }
  } catch (error) {
    if (error instanceof ConfigError) return fail("This is not switched on yet.", 503);
    console.error("[client-settings] failed", error);
    return fail("That did not save. Try again.", 500);
  }
}
