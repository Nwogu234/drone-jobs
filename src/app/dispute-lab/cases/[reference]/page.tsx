import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CaseVote from "@/components/dispute/CaseVote";
import { formatDay } from "@/components/dispute/CaseParts";
import { CATEGORY_SHORT, outcomeHeadline } from "@/config/disputes";
import { countryName, serviceName } from "@/lib/brief-text";
import { getPublishedCase } from "@/lib/dispute-gallery";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { reference: string } }): Promise<Metadata> {
  const c = await getPublishedCase(params.reference);
  if (!c) return { title: "Case not found", robots: { index: false } };
  return {
    title: `Case ${c.reference}: ${CATEGORY_SHORT[c.category] ?? "Dispute"} · Dispute Lab`,
    description: c.public_summary.slice(0, 155),
    alternates: { canonical: `/dispute-lab/cases/${c.reference}` },
  };
}

export default async function PublicCase({ params }: { params: { reference: string } }) {
  const c = await getPublishedCase(params.reference);
  if (!c) notFound();
  const votes = c.fair + c.unfair;
  return (
    <div className="container-page max-w-3xl pb-14 pt-6 lg:pt-10">
      <Link href="/dispute-lab/cases" className="text-sm text-brand-300 hover:text-brand-200">← All cases</Link>
      <p className="eyebrow mt-4">Case {c.reference}</p>
      <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">
        {CATEGORY_SHORT[c.category] ?? "Dispute"}: {serviceName(c.service_slug)}
      </h1>
      <p className="readout mt-2 text-xs text-slate-400">
        {countryName(c.country_code)} · raised by the {c.claimant_role} · published {formatDay(c.published_at)}
      </p>

      <div className="card mt-6 overflow-hidden">
        <div className="panel-head">Anonymous summary</div>
        <div className="p-5">
          <p className="whitespace-pre-wrap leading-relaxed text-slate-200">{c.public_summary}</p>
          <p className="mt-4 font-semibold text-emerald-300">Decision: {outcomeHeadline(c.verdict_outcome, c.claimant_role)}</p>
          {c.decided_without_reply && <p className="mt-1 text-sm text-slate-400">The other side did not reply in time, so it was decided on the evidence given.</p>}
          {c.appeal_result && <p className="mt-1 text-sm text-slate-400">This case was appealed. {c.appeal_result.startsWith("Decision upheld") ? "The decision was upheld." : "The decision was changed on appeal."}</p>}
          <p className="readout mt-4 text-[11px] text-slate-500">
            {votes ? `${Math.round((c.fair / votes) * 100)}% of ${votes} voter${votes === 1 ? "" : "s"} say fair` : "No votes yet"}
          </p>
        </div>
      </div>

      <div className="mt-5">
        <CaseVote reference={c.reference} />
      </div>

      {c.opinions.length > 0 && (
        <div className="mt-8">
          <p className="readout-label">Opinions</p>
          <ul className="mt-3 space-y-3">
            {c.opinions.map((o) => (
              <li key={o.id} className="card p-4 text-sm text-slate-300">
                <p className="whitespace-pre-wrap">{o.body}</p>
                <p className="readout mt-2 text-[10px] text-slate-500">Anonymous · {formatDay(o.created_at)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
