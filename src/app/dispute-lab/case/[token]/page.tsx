import type { Metadata } from "next";
import Link from "next/link";
import CaseActions from "@/components/dispute/CaseActions";
import { EvidenceList, RundownView, Statement, StatusTrack, formatDay } from "@/components/dispute/CaseParts";
import DisputeFiling from "@/components/dispute/DisputeFiling";
import { DISPUTE_CATEGORIES, DISPUTE_RULES, EVIDENCE_BUCKET, EVIDENCE_MIME_TYPES, categoryLabel, outcomeForParty, outcomeHeadline, partyWon } from "@/config/disputes";
import { briefReference, serviceName, countryName } from "@/lib/brief-text";
import {
  appealOpen,
  canSeeEvidence,
  canSubmit,
  caseForToken,
  fileLimit,
  formatAmount,
  isOverdue,
  openQuestions,
  partyRole,
  sweepOverdue,
  type Party,
  type Question,
} from "@/lib/disputes";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const metadata: Metadata = {
  title: "Your case · Dispute Lab",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function Missing() {
  return (
    <div className="container-page py-16">
      <div className="card mx-auto max-w-lg p-6 text-center">
        <p className="readout text-xs text-slate-400">Case not found</p>
        <p className="mt-3 text-slate-200">This link is not valid. Ask for a new one on the Dispute Lab page.</p>
        <Link href="/dispute-lab" className="btn-primary mt-5">Go to the Dispute Lab</Link>
      </div>
    </div>
  );
}

export default async function CasePage({ params }: { params: { token: string } }) {
  const first = await caseForToken(params.token).catch(() => null);
  if (!first) return <Missing />;
  // A case past a deadline is decided on the evidence we have.
  if (isOverdue(first.bundle.dispute)) {
    await sweepOverdue(1).catch(() => 0);
  }
  const ctx = (await caseForToken(params.token).catch(() => null)) ?? first;
  const { bundle, party } = ctx;
  const { dispute: d, brief, evidence } = bundle;
  const me = partyRole(d, party);
  const other = me === "client" ? "pilot" : "client";
  const decided = d.status === "decided" || d.status === "appealed";
  const amount = formatAmount(d);
  const href = (id: string) => `/api/disputes/${params.token}/evidence/${id}`;
  const claimantFiles = evidence.filter((e) => e.party === "claimant" && canSeeEvidence(d, party, e) && (e.submitted || party === "claimant"));
  const respondentFiles = evidence.filter((e) => e.party === "respondent" && e.submitted && canSeeEvidence(d, party, e));
  const myOpen = openQuestions(bundle, party);
  const mySubmitted = evidence.filter((e) => e.party === party && e.submitted).length;
  // Each side sees its own questions; the other side's once it is allowed to see their evidence.
  const visibleQuestions = bundle.questions.filter(
    (q) => !myOpen.some((o) => o.id === q.id) && canSeeEvidence(d, party, { party: q.party, submitted: true }),
  );
  const appealDeadline = d.decided_at ? formatDay(new Date(new Date(d.decided_at).getTime() + DISPUTE_RULES.appealDays * 86400000).toISOString()) : null;

  return (
    <div className="container-page max-w-3xl pb-14 pt-6 lg:pt-10">
      <p className="eyebrow">Dispute Lab · {d.reference}</p>
      <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">
        {party === "claimant" ? "Your case" : decided ? "The dispute about your job" : "A dispute has been raised about your job"}
      </h1>
      <p className="readout mt-2 text-xs text-slate-400">
        {serviceName(brief.service_slug)} · {brief.job_location_query}, {countryName(brief.country_code)} · Job {briefReference(brief.id)}
      </p>
      <p className="mt-1 text-sm text-slate-400">You are the {me} on this job.</p>

      <div className="mt-6">
        <StatusTrack status={d.status} />
      </div>

      <div className="mt-8 space-y-5">
        {d.status === "withdrawn" && (
          <div className="card p-5 text-slate-200">This case was withdrawn and is closed.</div>
        )}

        {/* Decision */}
        {decided && d.verdict_outcome && (
          <div className="card overflow-hidden border-emerald-400/30">
            <div className="panel-head !text-emerald-300">
              <span>Decision</span>
              <span className="text-slate-500">{formatDay(d.decided_at)}</span>
            </div>
            <div className="p-5">
              <p className="text-lg font-semibold text-white">{outcomeHeadline(d.verdict_outcome, d.claimant_role)}</p>
              <p className="mt-1 text-sm font-medium text-emerald-200">{outcomeForParty(d.verdict_outcome, party)}</p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{d.verdict_summary}</p>
              {d.verdict_remedy && (
                <p className="mt-3 text-sm text-slate-200"><span className="font-semibold">What should happen now: </span>{d.verdict_remedy}</p>
              )}
              {d.strike_party && (
                <p className="mt-3 text-sm text-amber-200">The {d.strike_party} received a strike.</p>
              )}
              {d.appeal_result && <p className="mt-3 text-sm text-slate-300"><span className="font-semibold">Appeal: </span>{d.appeal_result}</p>}
              {d.status === "appealed" && (
                <div className="mt-3 rounded-lg border border-amber-400/30 p-3 text-sm text-amber-100">
                  <p>
                    {d.appeal_party === party ? "You have appealed." : `The ${d.appeal_party === "claimant" ? d.claimant_role : d.claimant_role === "client" ? "pilot" : "client"} has appealed.`}{" "}
                    A senior admin is looking at the whole case again, for both sides. We aim to email you the result within {DISPUTE_RULES.reviewDays} days.
                  </p>
                  {d.appeal_party === party && d.appeal_text && (
                    <p className="mt-2 whitespace-pre-wrap text-slate-300"><span className="font-semibold">Your appeal: </span>{d.appeal_text}</p>
                  )}
                </div>
              )}
              <p className="mt-4 text-xs text-slate-500">
                This is a platform decision, not a legal ruling. We do not hold money and cannot force a payment or refund.
                {partyWon(d.verdict_outcome, party) === true
                  ? " If the other side does not do what the decision says, you can use the case report as evidence, for example in the small claims court."
                  : " The case report records the decision and the evidence from both sides."}
              </p>
              <Link href={`/dispute-lab/case/${params.token}/report`} className="btn-secondary mt-4 w-full sm:w-auto">
                Open the case report
              </Link>
            </div>
          </div>
        )}

        {d.status === "awaiting_review" && (
          <div className="card p-5">
            <p className="font-semibold text-white">Being decided</p>
            <p className="mt-1 text-sm text-slate-400">
              {d.decided_without_reply && party === "claimant"
                ? `The other side did not reply within ${DISPUTE_RULES.responseDays} days, so the case is being decided on your evidence. `
                : "Both sides have been heard. "}
              Our AI has weighed the evidence and a senior member of our team is checking its recommendation. We aim to email you the decision
              within {DISPUTE_RULES.reviewDays} days{d.responded_at || d.response_due_at ? `, by ${formatDay(new Date(new Date(d.responded_at ?? d.response_due_at ?? d.updated_at).getTime() + DISPUTE_RULES.reviewDays * 86400000).toISOString())}` : ""}.
            </p>
          </div>
        )}

        {d.status === "awaiting_info" && myOpen.length === 0 && (
          <div className="card p-5">
            <p className="font-semibold text-white">More information requested</p>
            <p className="mt-1 text-sm text-slate-400">
              {bundle.questions.some((q) => q.round === d.info_round && q.party === party)
                ? "Thank you for your answers. "
                : `Our AI needs a little more information from the ${other} before it can recommend a decision. `}
              {`We are waiting for the rest of the answers, until ${formatDay(d.info_due_at)} at the latest. Then the case goes to our team.`}
            </p>
          </div>
        )}

        {d.status === "awaiting_response" && party === "claimant" && (
          <div className="card p-5">
            <p className="font-semibold text-white">Case sent</p>
            <p className="mt-1 text-sm text-slate-400">
              We have asked the {other} to defend themselves. They have until {formatDay(d.response_due_at)}. If they do not reply, the case is decided on your evidence. You will see their reply, if any, with the decision.
            </p>
          </div>
        )}

        {/* What the respondent must answer */}
        {party === "respondent" && d.status === "awaiting_response" && (
          <div className="card border-amber-400/30 p-5">
            <p className="font-semibold text-white">What the complaint is about</p>
            <p className="mt-1 text-sm text-slate-300">
              {categoryLabel(d.category)}{amount ? ` (${amount})` : ""}. Reply by <strong>{formatDay(d.response_due_at)}</strong>. If you do not, the case is decided on the other side&apos;s evidence.
            </p>
          </div>
        )}

        {d.claimant_rundown && d.status !== "draft" && (
          <RundownView title={`What we know from the ${d.claimant_role}'s side`} rundown={d.claimant_rundown} />
        )}

        {d.status !== "draft" && (
          <>
            <Statement title={party === "claimant" ? "Your complaint" : `The ${d.claimant_role}'s complaint`} text={d.claimant_statement} />
            <div>
              <p className="readout-label mb-2">{party === "claimant" ? "Your evidence" : `The ${d.claimant_role}'s evidence`}</p>
              <EvidenceList files={claimantFiles} hrefFor={(f) => href(f.id)} empty="No files." />
            </div>
          </>
        )}

        {(party === "respondent" || decided) && d.respondent_statement && (
          <>
            <Statement title={party === "respondent" ? "Your defence" : `The ${other}'s defence`} text={d.respondent_statement} />
            <div>
              <p className="readout-label mb-2">{party === "respondent" ? "Your evidence" : `The ${other}'s evidence`}</p>
              <EvidenceList files={respondentFiles} hrefFor={(f) => href(f.id)} empty="No files." />
            </div>
          </>
        )}

        {visibleQuestions.length > 0 && <FollowUps questions={visibleQuestions} viewer={party} me={me} other={other} />}

        {myOpen.length > 0 && (
          <DisputeFiling
            token={params.token}
            party={party}
            categories={[]}
            maxFiles={Math.max(0, fileLimit(d) - mySubmitted)}
            maxBytes={DISPUTE_RULES.maxFileBytes}
            bucket={EVIDENCE_BUCKET}
            accept={EVIDENCE_MIME_TYPES.join(",")}
            existing={evidence.filter((e) => e.party === party && !e.submitted).map((e) => ({ id: e.id, name: e.file_name, size: e.size_bytes }))}
            questions={myOpen.map((q) => ({ id: q.id, question: q.question }))}
            dueDate={formatDay(d.info_due_at)}
            maxAnswerChars={DISPUTE_RULES.maxAnswerChars}
          />
        )}

        {canSubmit(d, party) && (
          <DisputeFiling
            token={params.token}
            party={party}
            categories={DISPUTE_CATEGORIES.filter((c) => c.who === "both" || c.who === me).map((c) => ({ value: c.value, label: c.label }))}
            maxFiles={DISPUTE_RULES.maxFilesPerSide}
            maxBytes={DISPUTE_RULES.maxFileBytes}
            bucket={EVIDENCE_BUCKET}
            accept={EVIDENCE_MIME_TYPES.join(",")}
            existing={evidence.filter((e) => e.party === party && !e.submitted).map((e) => ({ id: e.id, name: e.file_name, size: e.size_bytes }))}
          />
        )}

        {d.status !== "withdrawn" && d.status !== "draft" && (
          <CaseActions
            token={params.token}
            canAppeal={appealOpen(d)}
            appealDeadline={appealDeadline}
            canWithdraw={party === "claimant" && ["awaiting_response", "awaiting_info", "awaiting_review"].includes(d.status)}
            requested={party === "claimant" ? d.claimant_opt_out : d.respondent_opt_out}
            showPrivacy
          />
        )}
      </div>
    </div>
  );
}

function FollowUps({ questions, viewer, me, other }: { questions: Question[]; viewer: Party; me: string; other: string }) {
  return (
    <div className="card overflow-hidden">
      <div className="panel-head">Follow-up questions</div>
      <ol className="divide-y divide-slate-800">
        {questions.map((q) => (
          <li key={q.id} className="p-5 text-sm">
            <p className="readout-label">
              Round {q.round} · to {q.party === viewer ? "you" : `the ${other}`}
              {q.party === viewer ? ` (the ${me})` : ""}
            </p>
            <p className="mt-1 font-medium text-white">{q.question}</p>
            <p className="mt-2 whitespace-pre-wrap text-slate-300">{q.answer ?? "No answer was given by the deadline."}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
