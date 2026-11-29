import { NextResponse } from "next/server";
import { absoluteUrl } from "@/config/site";
import { DISPUTE_RULES } from "@/config/disputes";
import { appealOpen, caseForToken, grantAccess, notifyParty, partyEmail, updateDispute, type Party } from "@/lib/disputes";
import { adminNotificationEmail, sendEmails } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { cleanMultiline } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Appeal, ask for a case to be taken out of the public gallery, or withdraw a case. */
export async function POST(request: Request, { params }: { params: { token: string } }) {
  if (!rateLimit(`dispute-action:${clientIp(request)}`, 20, 60 * 60 * 1000)) return fail("Too many attempts.", 429);
  const ctx = await caseForToken(params.token).catch(() => null);
  if (!ctx) return fail("This link is not valid.", 404);
  const { bundle, party } = ctx;
  const d = bundle.dispute;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = body?.action;

  // The company decides what the gallery shows (see /terms). A side can ask for removal with a reason.
  if (action === "gallery_request") {
    const already = party === "claimant" ? d.claimant_opt_out : d.respondent_opt_out;
    if (already) return fail("You have already asked. We will email you our decision.", 409);
    const reason = cleanMultiline(body?.text, 2000);
    if (reason.length < 20) return fail("Tell us why it should be kept out of the gallery (at least 20 characters).");
    const who = party === "claimant" ? d.claimant_role : d.claimant_role === "client" ? "pilot" : "client";
    const stamp = new Date().toISOString();
    const note = `${d.gallery_request_note ? `${d.gallery_request_note}\n\n` : ""}${stamp.slice(0, 10)}, the ${who}: ${reason}`;
    await updateDispute(d.id, {
      ...(party === "claimant" ? { claimant_opt_out: true } : { respondent_opt_out: true }),
      gallery_request_note: note,
      gallery_request_at: stamp,
    });
    const adminNote = adminNotificationEmail(`Gallery takedown request on dispute ${d.reference}`, [
      `The ${who} asked for this case to be taken out of the public case gallery. The decision is yours.`,
      `Their reason: ${reason}`,
      absoluteUrl(`/admin/disputes/${d.id}`),
    ]);
    if (adminNote) await sendEmails([adminNote]);
    return NextResponse.json({ ok: true });
  }

  if (action === "appeal") {
    if (!appealOpen(d)) return fail("This case can no longer be appealed.", 409);
    const text = cleanMultiline(body?.text, 4000);
    if (text.length < DISPUTE_RULES.minAppealChars) return fail(`Explain why the decision is wrong (at least ${DISPUTE_RULES.minAppealChars} characters). New evidence helps most.`);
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
    const appellant = party === "claimant" ? d.claimant_role : d.claimant_role === "client" ? "pilot" : "client";
    for (const side of ["claimant", "respondent"] as Party[]) {
      const token = await grantAccess(d.id, side, partyEmail(bundle, side));
      await notifyParty(
        bundle,
        side,
        `Appeal on case ${d.reference}`,
        [
          side === party ? "We have your appeal. Here is what you sent:" : `The ${appellant} has appealed the decision.`,
          side === party ? text : "",
          `A senior admin will look at the whole case again, for both sides. Each case can be appealed once, and the appeal result is final on the platform. We aim to email you the result within ${DISPUTE_RULES.reviewDays} days.`,
        ].filter(Boolean),
        { label: "View your case", token },
      );
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "withdraw") {
    if (party !== "claimant" || !["draft", "awaiting_response", "awaiting_info", "awaiting_review"].includes(d.status)) {
      return fail("This case can no longer be withdrawn.", 409);
    }
    await updateDispute(d.id, { status: "withdrawn" });
    return NextResponse.json({ ok: true });
  }

  return fail("Unknown action.");
}
