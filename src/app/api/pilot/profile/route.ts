import { NextResponse } from "next/server";
import { checkPilotProfile, describeChanges } from "@/lib/account-settings";
import { pilotFromToken } from "@/lib/bids";
import { adminNotificationEmail, sendEmail } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(error: string, status = 400, field?: string) {
  return NextResponse.json({ ok: false, error, field }, { status });
}

/** A pilot saves their Profile page (private desk link as the key). */
export async function POST(request: Request) {
  if (!rateLimit(`pilot-profile:${clientIp(request)}`, 20, 10 * 60 * 1000)) {
    return fail("Too many saves. Wait a few minutes and try again.", 429);
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Invalid request body.");
  try {
    const supabase = getServiceClient();
    const pilot = typeof body.token === "string" ? await pilotFromToken(supabase, body.token) : null;
    if (!pilot) return fail("This link has expired. Ask for a new one on the pilot desk page.", 401);
    if (pilot.suspended_at) return fail("Your account is suspended, so the profile cannot be changed. Write to us.", 403);

    const check = await checkPilotProfile(pilot, body);
    if (!check.ok) return fail(check.error, check.status ?? 400, check.field);

    const { bio, ...core } = check.update;
    let { error } = await supabase.from("pilots").update({ ...core, bio }).eq("id", pilot.id);
    let bioSaved = true;
    if (error && /bio/i.test(error.message)) {
      // The new SQL has not been run yet: save everything except the "about" text.
      bioSaved = false;
      ({ error } = await supabase.from("pilots").update(core).eq("id", pilot.id));
    }
    if (error) {
      // Before the account settings SQL is run, the database does not let the site change these columns yet.
      if (error.code === "42501" || /permission denied/i.test(error.message)) {
        return fail("Profile editing switches on shortly. Nothing was changed.", 503);
      }
      throw new Error(error.message);
    }

    const changes = describeChanges(pilot, check.update);
    // The owner sees licence and name changes, because pilots are listed without a manual check.
    if (changes.some((c) => /^(Business name|Licence ID|Certification)/.test(c))) {
      const note = adminNotificationEmail(`Pilot profile changed: ${check.update.business_name}`, [
        `${pilot.business_name} (${pilot.email}) changed their profile:`,
        ...changes,
      ]);
      if (note) await sendEmail(note).catch(() => null);
    }
    return NextResponse.json({ ok: true, changed: changes.length, bioSaved });
  } catch (error) {
    if (error instanceof ConfigError) return fail("This is not switched on yet.", 503);
    console.error("[pilot-profile] failed", error);
    return fail("Your profile was not saved. Try again.", 500);
  }
}
