import { NextResponse } from "next/server";
import { absoluteUrl } from "@/config/site";
import { appealOpen, caseForToken, updateDispute } from "@/lib/disputes";
import { adminNotificationEmail, sendEmails } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { cleanMultiline } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Appeal, opt out of (or back into) the public gallery, or withdraw a case. */
export async function POST(request: Request, { params }: { params: { token: string } }) {
  if (!rateLimit(`dispute-action:${clientIp(request)}`, 20, 60 * 60 * 1000)) return fail("Too many attempts.", 429);
  const ctx = await caseForToken(params.token).catch(() => null);
  if (!ctx) return fail("This link is not valid.", 404);
  const { bundle, party } = ctx;
  const d = bundle.dispute;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = body?.action;

  if (action === "opt_out" || action === "opt_in") {
    const optOut = action === "opt_out";
    const patch = party === "claimant" ? { claimant_opt_out: optOut } : { respondent_opt_out: optOut };
    await updateDispute(d.id, optOut ? { ...patch, published_at: null } : patch);
    return NextResponse.json({ ok: true });
  }

  if (action === "appeal") {
    if (!appealOpen(d)) return fail("This case can no longer be appealed.", 409);
    const text = cleanMultiline(body?.text, 4000);
    if (text.length < 40) return fail("Explain why the decision is wrong (at least 40 characters). New evidence helps most.");
    await updateDispute(d.id, {
      status: "appealed",
      appeal_party: party,
      appeal_text: text,
      appealed_at: new Date().toISOString(),
      published_at: null,
    });
    const note = adminNotificationEmail(`Appeal on dispute ${d.reference}`, [
      `The ${party === "claimant" ? "person who raised the case" : "other side"} has appealed. A Lord or Management admin needs to review it.`,
      absoluteUrl(`/admin/disputes/${d.id}`),
    ]);
    if (note) await sendEmails([note]);
    return NextResponse.json({ ok: true });
  }

  if (action === "withdraw") {
    if (party !== "claimant" || !["draft", "awaiting_response", "awaiting_review"].includes(d.status)) {
      return fail("This case can no longer be withdrawn.", 409);
    }
    await updateDispute(d.id, { status: "withdrawn" });
    return NextResponse.json({ ok: true });
  }

  return fail("Unknown action.");
}
