import { NextResponse } from "next/server";
import { cancelAccountClosure, listingState, requestAccountClosure } from "@/lib/account-settings";
import { issuePilotLink, pilotFromToken, pilotSettingsUrl } from "@/lib/bids";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import { cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

/**
 * Pilot Settings actions: pause or restart the listing, replace the private
 * link, ask to close the account (or take that back).
 */
export async function POST(request: Request) {
  if (!rateLimit(`pilot-settings:${clientIp(request)}`, 20, 10 * 60 * 1000)) {
    return fail("Too many changes. Wait a few minutes and try again.", 429);
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Invalid request body.");
  try {
    const supabase = getServiceClient();
    const pilot = typeof body.token === "string" ? await pilotFromToken(supabase, body.token) : null;
    if (!pilot) return fail("This link has expired. Ask for a new one on the pilot desk page.", 401);
    const state = listingState(pilot);

    switch (body.action) {
      case "pause": {
        if (state !== "live") return fail("Your listing is not live, so there is nothing to pause.");
        const { error } = await supabase
          .from("pilots")
          .update({ is_verified: false, listing_paused_at: new Date().toISOString() })
          .eq("id", pilot.id);
        if (error) {
          console.error("[pilot-settings] pause failed", error.message);
          return fail("Pausing switches on shortly. Nothing was changed.", 503);
        }
        return NextResponse.json({ ok: true });
      }
      case "resume": {
        if (state !== "paused") {
          return fail(
            state === "live"
              ? "Your listing is already live."
              : "Our team has hidden your listing, so it cannot be restarted from here. Reply to any of our emails.",
          );
        }
        const { error } = await supabase
          .from("pilots")
          .update({ is_verified: true, listing_paused_at: null })
          .eq("id", pilot.id)
          .is("suspended_at", null);
        if (error) throw new Error(error.message);
        return NextResponse.json({ ok: true });
      }
      case "new-link": {
        // Only the newest link works, so this signs out anyone holding the old one.
        const token = await issuePilotLink(supabase, pilot.id);
        return NextResponse.json({ ok: true, url: pilotSettingsUrl(token), path: `/pilot/bids/${token}/settings?newlink=1` });
      }
      case "close": {
        const result = await requestAccountClosure(supabase, {
          type: "pilot",
          accountId: pilot.id,
          email: pilot.email,
          name: pilot.business_name,
          reason: cleanString(body.reason, 500),
        });
        return result.ok ? NextResponse.json({ ok: true }) : fail(result.error, 503);
      }
      case "cancel-close": {
        const ok = await cancelAccountClosure(supabase, "pilot", pilot.id);
        return ok ? NextResponse.json({ ok: true }) : fail("Could not save. Try again.", 500);
      }
      default:
        return fail("Unknown action.");
    }
  } catch (error) {
    if (error instanceof ConfigError) return fail("This is not switched on yet.", 503);
    console.error("[pilot-settings] failed", error);
    return fail("That did not save. Try again.", 500);
  }
}
