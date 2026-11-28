import type { Metadata } from "next";
import Link from "next/link";
import CaseActions from "@/components/dispute/CaseActions";
import { EvidenceList, RundownView, Statement, StatusTrack, formatDay } from "@/components/dispute/CaseParts";
import DisputeFiling from "@/components/dispute/DisputeFiling";
import { DISPUTE_CATEGORIES, DISPUTE_RULES, EVIDENCE_BUCKET, EVIDENCE_MIME_TYPES, OUTCOME_LABELS, categoryLabel } from "@/config/disputes";
import { briefReference, serviceName, countryName } from "@/lib/brief-text";
import {
  appealOpen,
  canSeeEvidence,
  canSubmit,
  caseForToken,
  formatAmount,
  partyRole,
  sweepOverdue,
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
  // A case past its reply deadline is decided on the evidence we have.
  if (first.bundle.dispute.status === "awaiting_response" && first.bundle.dispute.response_due_at && new Date(first.bundle.dispute.response_due_at) < new Date()) {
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
  const appealDeadline = d.decided_at ? formatDay(new Date(new Date(d.decided_at).getTime() + DISPUTE_RULES.appealDays * 86400000).toISOString()) : null;

  return (
    <div className="container-page max-w-3xl pb-14 pt-6 lg:pt-10">
      <p className="eyebrow">Dispute Lab · {d.reference}</p>
      <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">
        {party === "claimant" ? "Your case" : "A dispute has been raised against you"}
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
              <p className="text-lg font-semibold text-white">{OUTCOME_LABELS[d.verdict_outcome]}</p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{d.verdict_summary}</p>
              {d.verdict_remedy && (
                <p className="mt-3 text-sm text-slate-200"><span className="font-semibold">What should happen now: </span>{d.verdict_remedy}</p>
              )}
              {d.strike_party && (
                <p className="mt-3 text-sm text-amber-200">The {d.strike_party} received a strike.</p>
              )}
              {d.appeal_result && <p className="mt-3 text-sm text-slate-300"><span className="font-semibold">Appeal: </span>{d.appeal_result}</p>}
              {d.status === "appealed" && <p className="mt-3 text-sm text-amber-200">An appeal is being reviewed.</p>}
              <p className="mt-4 text-xs text-slate-500">
                This is a platform decision, not a legal ruling. We do not hold money and cannot force a payment or refund.
                If the other side does not do what the decision says, you can use the case report as evidence, for example in the small claims court.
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
              Our AI has weighed the evidence and a senior member of our team is checking its recommendation. We will email you the decision.
            </p>
          </div>
        )}

        {d.status === "awaiting_response" && party === "claimant" && (
          <div className="card p-5">
            <p className="font-semibold text-white">Case sent</p>
            <p className="mt-1 text-sm text-slate-400">
              We have asked the {other} to defend themselves. They have until {formatDay(d.response_due_at)}. If they do not reply, the case is decided on your evidence.
            </p>
          </div>
        )}

        {/* What the respondent must answer */}
        {party === "respondent" && d.status === "awaiting_response" && (
          <div className="card border-amber-400/30 p-5">
            <p className="font-semibold text-white">What you are accused of</p>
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
            canWithdraw={party === "claimant" && ["awaiting_response", "awaiting_review"].includes(d.status)}
            requested={party === "claimant" ? d.claimant_opt_out : d.respondent_opt_out}
            showPrivacy
          />
        )}
      </div>
    </div>
  );
}
