import { NextResponse } from "next/server";
import { issuePendingPilotLink, pilotSettingsUrl } from "@/lib/bids";
import { pilotSettingsLinkEmail, sendEmail } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import { cleanString, isEmail } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Emails a registered pilot a fresh private link. The answer is the same
 * whether or not the email is registered, so the form cannot be used to
 * find out who is a pilot.
 */
export async function POST(request: Request) {
  if (!rateLimit(`pilot-link:${clientIp(request)}`, 5, 15 * 60 * 1000)) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Wait 15 minutes and try again." },
      { status: 429 },
    );
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }
  const email = cleanString(body.email, 254).toLowerCase();
  if (!isEmail(email)) {
    return NextResponse.json({ ok: false, error: "Enter the email you signed up with." }, { status: 400 });
  }
  if (!rateLimit(`pilot-link-email:${email}`, 3, 60 * 60 * 1000)) {
    return NextResponse.json({ ok: true });
  }

  try {
    const supabase = getServiceClient();
    const { data: pilot, error } = await supabase
      .from("pilots")
      .select("id, email, contact_name")
      .eq("email", email)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (pilot) {
      const token = await issuePendingPilotLink(supabase, pilot.id);
      const outcome = await sendEmail(pilotSettingsLinkEmail(pilot, pilotSettingsUrl(token)));
      if (!outcome.ok) console.error(`[pilot-link] email failed: ${outcome.error}`);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ConfigError) {
      return NextResponse.json({ ok: false, error: "This is not switched on yet." }, { status: 503 });
    }
    console.error("[pilot-link] failed", error);
    return NextResponse.json({ ok: false, error: "Something went wrong. Try again." }, { status: 500 });
  }
}
