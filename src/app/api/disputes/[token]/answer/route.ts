import { NextResponse } from "next/server";
import { DISPUTE_RULES } from "@/config/disputes";
import { caseForToken, closeQuestionRound, confirmEvidence, openQuestions } from "@/lib/disputes";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";
import { cleanMultiline } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// When the last answer comes in, the AI reads the case again.
export const maxDuration = 300;

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** One side answers the follow-up questions asked of them in the current round. */
export async function POST(request: Request, { params }: { params: { token: string } }) {
  if (!rateLimit(`dispute-answer:${clientIp(request)}`, 10, 60 * 60 * 1000)) return fail("Too many attempts. Try again later.", 429);
  const ctx = await caseForToken(params.token).catch(() => null);
  if (!ctx) return fail("This link is not valid.", 404);
  const { bundle, party } = ctx;
  const open = openQuestions(bundle, party);
  if (!open.length) return fail("There is nothing for you to answer right now. Reload the page.", 409);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const given = (body?.answers ?? {}) as Record<string, unknown>;
  const answers = open.map((q) => ({ id: q.id, text: cleanMultiline(given[q.id], DISPUTE_RULES.maxAnswerChars) }));
  if (answers.some((a) => a.text.length < 2)) return fail("Answer every question. If you do not know, say so.");
  const ids = Array.isArray(body?.evidence_ids) ? (body?.evidence_ids as unknown[]).filter((v): v is string => typeof v === "string") : [];

  const supabase = getServiceClient();
  const now = new Date().toISOString();
  for (const a of answers) {
    // Guarded on answered_at so a double click cannot overwrite an answer.
    const { error } = await supabase
      .from("dispute_questions")
      .update({ answer: a.text, answered_at: now })
      .eq("id", a.id)
      .eq("dispute_id", bundle.dispute.id)
      .is("answered_at", null);
    if (error) return fail("Your answers were not saved. Try again.", 500);
  }
  try {
    await confirmEvidence(bundle.dispute.id, party, ids);
  } catch (error) {
    console.error("[disputes] evidence check failed", error);
    return fail("We could not check your files just now. Nothing was lost. Wait a moment and press send again, and remove any file that shows an upload error.", 503);
  }

  // When every question in this round is answered, the AI reads the case again.
  const round = bundle.dispute.info_round;
  const { count } = await supabase
    .from("dispute_questions")
    .select("id", { count: "exact", head: true })
    .eq("dispute_id", bundle.dispute.id)
    .eq("round", round)
    .is("answered_at", null);
  if ((count ?? 0) === 0) await closeQuestionRound(bundle.dispute.id, round);
  return NextResponse.json({ ok: true });
}
