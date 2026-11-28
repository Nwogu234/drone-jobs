import type { Metadata } from "next";
import Link from "next/link";
import { formatDay } from "@/components/dispute/CaseParts";
import { CATEGORY_SHORT, OUTCOME_LABELS } from "@/config/disputes";
import { countryName, serviceName } from "@/lib/brief-text";
import { listPublishedCases } from "@/lib/dispute-gallery";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dispute Lab Case Gallery: How We Decide Disputes",
  description: "Anonymous summaries of real Dispute Lab cases between clients and drone pilots, with community votes on whether each decision was fair.",
  alternates: { canonical: "/dispute-lab/cases" },
};

export default async function CaseGallery() {
  const cases = await listPublishedCases();
  return (
    <div className="container-page pb-14 pt-6 lg:pt-10">
      <p className="eyebrow">Dispute Lab · Case gallery</p>
      <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">How we decide disputes</h1>
      <p className="mt-3 max-w-2xl text-slate-300">
        Every summary is anonymous and checked by our team. No names, photos, videos or addresses are shown, and either side
        can keep their case out of the gallery. Vote on whether each decision was fair. Votes never change a decision.
      </p>

      {cases.length === 0 ? (
        <div className="card mt-8 p-6 text-slate-300">
          No cases published yet. <Link href="/dispute-lab" className="text-brand-300 underline">How the Dispute Lab works</Link>
        </div>
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {cases.map((c) => {
            const votes = c.fair + c.unfair;
            return (
              <li key={c.reference}>
                <Link href={`/dispute-lab/cases/${c.reference}`} className="card block h-full p-5 hover:border-brand-400/50">
                  <p className="readout text-[11px] text-slate-500">
                    {c.reference} · {formatDay(c.published_at)}
                  </p>
                  <p className="mt-2 font-semibold text-white">
                    {CATEGORY_SHORT[c.category] ?? c.category} · {serviceName(c.service_slug)}
                  </p>
                  <p className="text-sm text-slate-400">{countryName(c.country_code)} · raised by the {c.claimant_role}</p>
                  <p className="mt-3 line-clamp-3 text-sm text-slate-300">{c.public_summary}</p>
                  <p className="mt-3 text-sm font-medium text-emerald-300">{OUTCOME_LABELS[c.verdict_outcome]}</p>
                  <p className="readout mt-2 text-[11px] text-slate-500">
                    {votes ? `${Math.round((c.fair / votes) * 100)}% say fair · ${votes} vote${votes === 1 ? "" : "s"}` : "No votes yet"}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
