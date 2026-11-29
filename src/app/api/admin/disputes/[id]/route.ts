import { NextResponse } from "next/server";
import { DISPUTE_RULES, OUTCOME_LABELS, outcomeForParty, outcomeHeadline, partyWon } from "@/config/disputes";
import { isDispatchAdmin } from "@/lib/admin-auth";
import {
  applyStrike,
  evidenceLink,
  grantAccess,
  loadCase,
  notifyParty,
  partyEmail,
  revokeStrike,
  closeQuestionRound,
  revokeStrikesFor,
  transitionDispute,
  runDeliberation,
  startQuestionRound,
  updateDispute,
  type CaseBundle,
  type Dispute,
  type Party,
} from "@/lib/disputes";
import { getServiceClient } from "@/lib/supabase";
import { cleanMultiline, cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function back(request: Request, id: string, flash?: string) {
  const url = new URL(`/admin/disputes/${id}`, request.url);
  if (flash) url.searchParams.set("done", flash);
  return NextResponse.redirect(url, 303);
}

/** Admins open evidence files through here. */
export async function GET(request: Request, { params }: { params: { id: string } }) {
  if (!(await isDispatchAdmin())) return new NextResponse("Not found", { status: 404 });
  const evidenceId = new URL(request.url).searchParams.get("evidence");
  const { data } = await getServiceClient()
    .from("dispute_evidence")
    .select("storage_path")
    .eq("id", evidenceId ?? "")
    .eq("dispute_id", params.id)
    .maybeSingle();
  const url = data ? await evidenceLink(data.storage_path as string) : null;
  return url ? NextResponse.redirect(url, 302) : new NextResponse("Not found", { status: 404 });
}

function readVerdict(form: FormData) {
  const outcome = cleanString(form.get("outcome"), 20) as Dispute["verdict_outcome"];
  const strikeRaw = cleanString(form.get("strike"), 10);
  return {
    outcome: outcome && outcome in OUTCOME_LABELS ? outcome : null,
    summary: cleanMultiline(form.get("summary"), 4000),
    remedy: cleanMultiline(form.get("remedy"), 1000),
    strike: (strikeRaw === "pilot" || strikeRaw === "client" ? strikeRaw : null) as "pilot" | "client" | null,
    strikeReason: cleanString(form.get("strike_reason"), 300),
    publicSummary: cleanMultiline(form.get("public_summary"), 2000),
  };
}

function strikeLine(party: "pilot" | "client", count: number): string {
  const who = party === "pilot" ? "The pilot" : "The client";
  if (count >= DISPUTE_RULES.strikesToSuspend) return `${who} has been given a strike and has now reached ${count} strikes, so their account is suspended.`;
  return `${who} has been given a strike (${count} of ${DISPUTE_RULES.strikesToSuspend}; ${DISPUTE_RULES.strikesToSuspend} means suspension).`;
}

async function tellBothSides(bundle: CaseBundle, subject: string, paragraphs: (party: Party) => string[]) {
  for (const party of ["claimant", "respondent"] as Party[]) {
    const token = await grantAccess(bundle.dispute.id, party, partyEmail(bundle, party));
    await notifyParty(bundle, party, subject, paragraphs(party), { label: "Read the decision", token });
  }
}

function decisionParagraphs(
  bundle: CaseBundle,
  v: { outcome: string; summary: string; remedy: string },
  strikeText: string | null,
  party: Party,
): string[] {
  const won = partyWon(v.outcome, party);
  return [
    `Decision: ${outcomeHeadline(v.outcome, bundle.dispute.claimant_role)}. ${outcomeForParty(v.outcome, party)}`,
    v.summary,
    v.remedy ? `What should happen now: ${v.remedy}` : "",
    strikeText ?? "",
    won
      ? "Hire a Drone does not hold money and cannot force a payment or refund. If the other side does not do what the decision says, you can download the case report from your case page and use it as evidence, for example in the small claims court."
      : "Hire a Drone does not hold money. This is a platform decision, not a legal ruling. The case report on your case page records the decision.",
    `If you think the decision is wrong, you can appeal once within ${DISPUTE_RULES.appealDays} days from your case page.`,
  ].filter(Boolean);
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  if (!(await isDispatchAdmin())) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  if (!form) return back(request, params.id);
  const action = cleanString(form.get("action"), 40);
  const bundle = await loadCase(params.id);
  if (!bundle) return NextResponse.redirect(new URL("/admin/disputes", request.url), 303);
  const d = bundle.dispute;
  const supabase = getServiceClient();

  switch (action) {
    case "rerun": {
      if (!["awaiting_review", "appealed"].includes(d.status)) return back(request, d.id);
      const keep = d.status;
      // On appeal the AI may not ask new questions; it advises on what is there.
      await runDeliberation(bundle, { allowQuestions: keep !== "appealed" });
      if (keep === "appealed") await updateDispute(d.id, { status: "appealed" });
      return back(request, d.id, "rerun");
    }

    case "ask": {
      if (d.status !== "awaiting_review") return back(request, d.id);
      const questions = (["claimant", "respondent"] as Party[])
        .map((to) => ({ to, question: cleanMultiline(form.get(`q_${to}`), 600) }))
        .filter((q) => q.question.length > 5);
      if (!questions.length) return back(request, d.id, "no_question");
      await startQuestionRound(bundle, questions, "admin");
      return back(request, d.id, "asked");
    }

    case "info_close": {
      if (d.status !== "awaiting_info") return back(request, d.id);
      await closeQuestionRound(d.id, d.info_round);
      return back(request, d.id, "info_closed");
    }

    case "approve": {
      if (d.status !== "awaiting_review") return back(request, d.id);
      const v = readVerdict(form);
      if (!v.outcome || v.summary.length < 20) return back(request, d.id, "missing");
      const moved = await transitionDispute(d.id, "awaiting_review", {
        status: "decided",
        verdict_outcome: v.outcome,
        verdict_summary: v.summary,
        verdict_remedy: v.remedy || null,
        strike_party: v.strike,
        decided_at: new Date().toISOString(),
        decided_by: "Admin",
        public_summary: v.publicSummary || d.public_summary,
      });
      if (!moved) return back(request, d.id);
      let strikeText: string | null = null;
      if (v.strike) {
        const count = await applyStrike(bundle, v.strike, v.strikeReason || `Dispute ${d.reference}`);
        strikeText = strikeLine(v.strike, count);
      }
      await tellBothSides(bundle, `Decision on case ${d.reference}`, (party) =>
        decisionParagraphs(bundle, { outcome: v.outcome as string, summary: v.summary, remedy: v.remedy }, strikeText, party),
      );
      return back(request, d.id, "approved");
    }

    case "appeal_uphold": {
      if (d.status !== "appealed") return back(request, d.id);
      const note = cleanMultiline(form.get("appeal_note"), 2000);
      if (note.length < 10) return back(request, d.id, "missing");
      const moved = await transitionDispute(d.id, "appealed", { status: "decided", appeal_result: `Decision upheld. ${note}`, appeal_decided_at: new Date().toISOString() });
      if (!moved) return back(request, d.id);
      await tellBothSides(bundle, `Appeal result on case ${d.reference}`, () => [
        "We reviewed the appeal. The original decision stands.",
        note,
        "This was the final review on the platform.",
      ]);
      return back(request, d.id, "upheld");
    }

    case "appeal_overturn": {
      if (d.status !== "appealed") return back(request, d.id);
      const v = readVerdict(form);
      const note = cleanMultiline(form.get("appeal_note"), 2000);
      if (!v.outcome || v.summary.length < 20 || note.length < 10) return back(request, d.id, "missing");
      const moved = await transitionDispute(d.id, "appealed", {
        status: "decided",
        verdict_outcome: v.outcome,
        verdict_summary: v.summary,
        verdict_remedy: v.remedy || null,
        strike_party: v.strike,
        appeal_result: `Decision changed. ${note}`,
        appeal_decided_at: new Date().toISOString(),
      });
      if (!moved) return back(request, d.id);
      await revokeStrikesFor(d.id, "Changed on appeal");
      let strikeText: string | null = null;
      if (v.strike) {
        const count = await applyStrike(bundle, v.strike, v.strikeReason || `Dispute ${d.reference} (on appeal)`);
        strikeText = strikeLine(v.strike, count);
      } else if (d.strike_party) {
        strikeText = "The strike from the first decision has been removed.";
      }
      await tellBothSides(bundle, `Appeal result on case ${d.reference}`, (party) => [
        "We reviewed the appeal and changed the decision.",
        note,
        ...decisionParagraphs(bundle, { outcome: v.outcome as string, summary: v.summary, remedy: v.remedy }, strikeText, party).slice(0, -1),
        "This was the final review on the platform.",
      ]);
      return back(request, d.id, "overturned");
    }

    case "save_public": {
      await updateDispute(d.id, { public_summary: cleanMultiline(form.get("public_summary"), 2000) || null });
      return back(request, d.id, "saved");
    }

    case "publish": {
      const summary = cleanMultiline(form.get("public_summary"), 2000) || d.public_summary;
      // Publishing is the company's decision (see /terms); a takedown request does not block it.
      const allowed = d.status === "decided" && Boolean(summary);
      if (!allowed) return back(request, d.id, "cannot_publish");
      await updateDispute(d.id, { public_summary: summary, published_at: new Date().toISOString() });
      return back(request, d.id, "published");
    }

    case "unpublish": {
      await updateDispute(d.id, { published_at: null });
      return back(request, d.id, "unpublished");
    }

    case "gallery_remove":
    case "gallery_keep": {
      const remove = action === "gallery_remove";
      const askers = (["claimant", "respondent"] as Party[]).filter((p) => (p === "claimant" ? d.claimant_opt_out : d.respondent_opt_out));
      await updateDispute(d.id, {
        claimant_opt_out: false,
        respondent_opt_out: false,
        gallery_request_note: `${d.gallery_request_note ?? ""}\n\n${new Date().toISOString().slice(0, 10)}: ${remove ? "Removed from the gallery." : "Kept in the gallery."}`.trim(),
        ...(remove ? { published_at: null } : {}),
      });
      for (const party of askers) {
        const token = await grantAccess(d.id, party, partyEmail(bundle, party));
        await notifyParty(
          bundle,
          party,
          `Your gallery request on case ${d.reference}`,
          remove
            ? ["We have taken this case out of the public case gallery, as you asked."]
            : [
                "We looked at your request and decided to keep the anonymous summary of this case in the public case gallery.",
                "It shows no names, photos, videos or addresses. Under our terms, what the gallery shows is our decision.",
              ],
          { label: "View your case", token },
        );
      }
      return back(request, d.id, remove ? "unpublished" : "kept");
    }

    case "withdraw": {
      if (["decided", "appealed"].includes(d.status)) return back(request, d.id);
      await updateDispute(d.id, { status: "withdrawn", published_at: null });
      return back(request, d.id, "closed");
    }

    case "revoke_strike": {
      const strikeId = cleanString(form.get("strike_id"), 60);
      if (strikeId) await revokeStrike(strikeId, cleanString(form.get("reason"), 200) || "Removed by admin");
      return back(request, d.id, "strike_removed");
    }

    case "opinion_approve":
    case "opinion_hide": {
      const opinionId = cleanString(form.get("opinion_id"), 60);
      await supabase
        .from("dispute_opinions")
        .update({ status: action === "opinion_approve" ? "approved" : "hidden" })
        .eq("id", opinionId)
        .eq("dispute_id", d.id);
      return back(request, d.id);
    }
  }

  return back(request, d.id);
}
