import type { Metadata } from "next";
import Link from "next/link";
import PrintButton from "@/components/dispute/PrintButton";
import { formatDay } from "@/components/dispute/CaseParts";
import { categoryLabel } from "@/config/disputes";
import { SITE } from "@/config/site";
import { briefReference, countryName, serviceName } from "@/lib/brief-text";
import { caseForToken, formatAmount } from "@/lib/disputes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Case report · Dispute Lab",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <tr className="border-b border-slate-200 align-top">
      <th className="w-44 py-2 pr-4 text-left font-medium text-slate-500">{label}</th>
      <td className="py-2 text-slate-900">{children}</td>
    </tr>
  );
}

/** A printable record of the case for the two sides, for example to take to the small claims court. */
export default async function CaseReport({ params }: { params: { token: string } }) {
  const ctx = await caseForToken(params.token).catch(() => null);
  const d = ctx?.bundle.dispute;
  if (!ctx || !d || !["decided", "appealed"].includes(d.status) || !d.verdict_outcome) {
    return (
      <div className="container-page py-16 text-center text-slate-300">
        The case report is ready once the case is decided. <Link href={`/dispute-lab/case/${params.token}`} className="text-brand-300 underline">Back to the case</Link>
      </div>
    );
  }
  const { brief, pilot, evidence } = ctx.bundle;
  const draft = d.ai_draft;
  const claimantName = d.claimant_role === "client" ? brief.client_name : pilot.business_name;
  const respondentName = d.claimant_role === "client" ? pilot.business_name : brief.client_name;
  const respondentRole = d.claimant_role === "client" ? "pilot" : "client";
  const files = evidence.filter((e) => e.submitted);

  return (
    <div className="bg-white py-8 text-slate-900 print:py-0">
      <div className="mx-auto max-w-3xl px-4 text-sm leading-relaxed sm:px-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-slate-500">{SITE.name} · Dispute Lab</p>
            <h1 className="mt-1 text-2xl font-bold">Case report {d.reference}</h1>
            {/* Printed at the foot of every page, so page 2 onwards still names the case (Manus 52). */}
            <div className="print-running" aria-hidden="true">
              Case report {d.reference}
            </div>
            <p className="text-slate-500">Generated {formatDay(new Date().toISOString())}</p>
          </div>
          <PrintButton />
        </div>

        <p className="mt-6 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs text-slate-700">
          This report records a platform decision made by {SITE.name} ({SITE.url.replace(/^https?:\/\//, "")}) under its marketplace standards.
          It is not a legal ruling. {SITE.name} did not hold any money for this job and is not a party to the agreement between the client and the pilot.
          The decision was recommended by an AI review of both sides&apos; evidence and approved by a member of the {SITE.name} team.
        </p>

        <h2 className="mt-8 text-lg font-bold">The job</h2>
        <table className="mt-2 w-full">
          <tbody>
            <Row label="Job reference">{briefReference(brief.id)}</Row>
            <Row label="Service">{serviceName(brief.service_slug)}</Row>
            <Row label="Location">{brief.job_location_query}, {countryName(brief.country_code)}</Row>
            <Row label="Posted">{formatDay(brief.created_at)}</Row>
            <Row label="Client">{brief.client_name}</Row>
            <Row label="Pilot">{pilot.business_name}</Row>
          </tbody>
        </table>

        <h2 className="mt-8 text-lg font-bold">The dispute</h2>
        <table className="mt-2 w-full">
          <tbody>
            <Row label="Raised by">{claimantName} (the {d.claimant_role})</Row>
            <Row label="Against">{respondentName}</Row>
            <Row label="Complaint">{categoryLabel(d.category)}</Row>
            {formatAmount(d) && <Row label="Amount in dispute">{formatAmount(d)}</Row>}
            <Row label="Raised">{formatDay(d.submitted_at)}</Row>
            <Row label="Reply">{d.responded_at ? formatDay(d.responded_at) : `No reply by the deadline (${formatDay(d.response_due_at)})`}</Row>
            <Row label="Decided">{formatDay(d.decided_at)}</Row>
          </tbody>
        </table>

        <h2 className="mt-8 text-lg font-bold">Decision</h2>
        <p className="mt-2 font-semibold">
          {d.verdict_outcome === "claimant"
            ? `In favour of ${claimantName} (the ${d.claimant_role}, who raised the case)`
            : d.verdict_outcome === "respondent"
              ? `In favour of ${respondentName} (the ${respondentRole}, who the case was raised against)`
              : d.verdict_outcome === "split"
                ? "Both sides partly at fault"
                : "Not enough evidence to decide"}
        </p>
        <p className="mt-2 whitespace-pre-wrap">{d.verdict_summary}</p>
        {d.verdict_remedy && <p className="mt-2"><strong>What should happen now:</strong> {d.verdict_remedy}</p>}
        {d.strike_party && <p className="mt-2">The {d.strike_party} received a strike on the platform.</p>}
        {d.appeal_result && <p className="mt-2"><strong>Appeal:</strong> {d.appeal_result}</p>}
        {d.status === "appealed" && <p className="mt-2"><strong>An appeal is under review.</strong></p>}

        {draft?.findings?.length ? (
          <>
            <h2 className="mt-8 text-lg font-bold">Findings</h2>
            <table className="mt-2 w-full">
              <tbody>
                {draft.findings.map((f, i) => (
                  <Row key={i} label={f.question}>{f.finding}</Row>
                ))}
              </tbody>
            </table>
          </>
        ) : null}

        <h2 className="mt-8 text-lg font-bold">Statements</h2>
        <h3 className="mt-3 font-semibold">{claimantName} (the {d.claimant_role})</h3>
        <p className="mt-1 whitespace-pre-wrap">{d.claimant_statement}</p>
        <h3 className="mt-4 font-semibold">{respondentName}</h3>
        <p className="mt-1 whitespace-pre-wrap">{d.respondent_statement || "No reply was given."}</p>

        {ctx.bundle.questions.length > 0 && (
          <>
            <h2 className="mt-8 text-lg font-bold">Follow-up questions</h2>
            <ol className="mt-2 space-y-3">
              {ctx.bundle.questions.map((q) => (
                <li key={q.id}>
                  <p className="font-semibold">
                    To {q.party === "claimant" ? claimantName : respondentName}, {formatDay(q.created_at)}: {q.question}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">{q.answer ?? "No answer was given by the deadline."}</p>
                </li>
              ))}
            </ol>
          </>
        )}

        <h2 className="mt-8 text-lg font-bold">Evidence on file</h2>
        {files.length ? (
          <ul className="mt-2 list-disc pl-5">
            {files.map((f) => (
              <li key={f.id}>
                {f.file_name} ({f.mime_type}), uploaded by the {f.party === "claimant" ? d.claimant_role : d.claimant_role === "client" ? "pilot" : "client"} on {formatDay(f.created_at)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2">No files were uploaded.</p>
        )}
        <p className="mt-2 text-xs text-slate-500">The original files are kept privately by {SITE.name} and can be provided on request from a court.</p>
      </div>
    </div>
  );
}
