import { NextResponse } from "next/server";
import { DISPUTE_CATEGORIES, DISPUTE_RULES, EVIDENCE_BUCKET, categoryLabel } from "@/config/disputes";
import {
  canSubmit,
  caseForToken,
  formatAmount,
  grantAccess,
  loadCase,
  notifyParty,
  partyEmail,
  runDeliberation,
  runRundown,
} from "@/lib/disputes";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";
import { cleanMultiline, cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The AI reads photos and documents, which can take a minute or two.
export const maxDuration = 300;

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

const CURRENCIES = ["GBP", "EUR", "USD", "CAD", "AUD", "AED", "ZAR", "NGN"];

/** Marks this side's uploaded files as sent, dropping any upload that never finished. */
async function confirmEvidence(disputeId: string, party: string, ids: string[]) {
  const supabase = getServiceClient();
  const { data: rows } = await supabase
    .from("dispute_evidence")
    .select("id, storage_path, submitted")
    .eq("dispute_id", disputeId)
    .eq("party", party)
    .eq("submitted", false);
  const { data: stored } = await supabase.storage.from(EVIDENCE_BUCKET).list(`${disputeId}/${party}`, { limit: 100 });
  const present = new Set((stored ?? []).map((o) => `${disputeId}/${party}/${o.name}`));
  for (const row of rows ?? []) {
    if (ids.includes(row.id as string) && present.has(row.storage_path as string)) {
      await supabase.from("dispute_evidence").update({ submitted: true }).eq("id", row.id);
    } else {
      await supabase.storage.from(EVIDENCE_BUCKET).remove([row.storage_path as string]);
      await supabase.from("dispute_evidence").delete().eq("id", row.id);
    }
  }
}

export async function POST(request: Request, { params }: { params: { token: string } }) {
  if (!rateLimit(`dispute-submit:${clientIp(request)}`, 10, 60 * 60 * 1000)) return fail("Too many attempts. Try again later.", 429);
  const ctx = await caseForToken(params.token).catch(() => null);
  if (!ctx) return fail("This link is not valid.", 404);
  const { bundle, party } = ctx;
  const d = bundle.dispute;
  if (!canSubmit(d, party)) return fail("This case has already moved on. Reload the page.", 409);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const statement = cleanMultiline(body?.statement, DISPUTE_RULES.maxStatementChars);
  if (statement.length < 40) return fail("Tell us what happened in a few sentences (at least 40 characters).");
  const ids = Array.isArray(body?.evidence_ids) ? (body?.evidence_ids as unknown[]).filter((v): v is string => typeof v === "string") : [];

  const supabase = getServiceClient();

  if (party === "claimant") {
    const category = cleanString(body?.category, 40);
    if (!DISPUTE_CATEGORIES.some((c) => c.value === category)) return fail("Choose what the problem is.");
    const rawAmount = cleanString(body?.amount, 20).replace(/[^0-9.]/g, "");
    const amount = rawAmount ? Math.round(Number(rawAmount) * 100) / 100 : null;
    if (amount != null && (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000)) return fail("Check the amount.");
    const currency = CURRENCIES.includes(cleanString(body?.currency, 3).toUpperCase()) ? cleanString(body?.currency, 3).toUpperCase() : "GBP";

    await confirmEvidence(d.id, party, ids);
    const now = new Date();
    const due = new Date(now.getTime() + DISPUTE_RULES.responseDays * 86400000);
    // Move the case on first, guarded on its status, so a double click cannot file it twice.
    const { data: moved } = await supabase
      .from("disputes")
      .update({
        category,
        amount,
        currency: amount != null ? currency : null,
        claimant_statement: statement,
        status: "awaiting_response",
        submitted_at: now.toISOString(),
        response_due_at: due.toISOString(),
        updated_at: now.toISOString(),
      })
      .eq("id", d.id)
      .eq("status", "draft")
      .select("id");
    if (!moved?.length) return fail("This case has already been sent.", 409);

    const fresh = await loadCase(d.id);
    if (fresh) {
      await runRundown(fresh, "claimant");
      const respondentToken = await grantAccess(d.id, "respondent", partyEmail(fresh, "respondent"));
      const otherRole = fresh.dispute.claimant_role === "client" ? "pilot" : "client";
      const amountText = formatAmount(fresh.dispute);
      await notifyParty(
        fresh,
        "respondent",
        `A dispute has been raised against you: case ${fresh.dispute.reference}`,
        [
          `The ${fresh.dispute.claimant_role} on this job says you broke our platform standards. Their complaint: ${categoryLabel(category)}${amountText ? ` (${amountText})` : ""}.`,
          `As the ${otherRole}, you can read what they say and their evidence, then give your side and upload your own proof.`,
          `Please reply by ${due.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}. If you do not reply in ${DISPUTE_RULES.responseDays} days, the case is decided on the evidence we have.`,
        ],
        { label: "Defend yourself", token: respondentToken },
      );
    }
    return NextResponse.json({ ok: true });
  }

  // The other side's reply.
  await confirmEvidence(d.id, party, ids);
  const { data: moved } = await supabase
    .from("disputes")
    .update({ respondent_statement: statement, responded_at: new Date().toISOString(), status: "awaiting_review", updated_at: new Date().toISOString() })
    .eq("id", d.id)
    .eq("status", "awaiting_response")
    .select("id");
  if (!moved?.length) return fail("This case has already moved on.", 409);

  const fresh = await loadCase(d.id);
  if (fresh) {
    await runDeliberation(fresh);
    const claimantToken = await grantAccess(d.id, "claimant", partyEmail(fresh, "claimant"));
    await notifyParty(
      fresh,
      "claimant",
      `The other side has replied: case ${fresh.dispute.reference}`,
      [
        "The other side has given their side of the story and their evidence.",
        "Our AI has weighed both sides and a member of our team is now checking its recommendation. We will email you the decision.",
      ],
      { label: "View your case", token: claimantToken },
    );
  }
  return NextResponse.json({ ok: true });
}
