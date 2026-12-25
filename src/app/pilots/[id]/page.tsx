import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import HeroBackdrop from "@/components/HeroBackdrop";
import PortfolioGallery from "@/components/PortfolioGallery";
import { isTestName } from "@/config/test-data";
import { getMarket } from "@/config/markets";
import { getService } from "@/config/services";
import { quoteHref } from "@/lib/pilot-links";
import { loadPaperLabels } from "@/lib/papers";
import { loadPortfolio } from "@/lib/portfolio";
import { getPublicClient } from "@/lib/supabase";
import { PUBLIC_PILOT_COLUMNS, type PublicPilot } from "@/lib/types";

export const dynamic = "force-dynamic";

const loadPilot = cache(async (id: string): Promise<PublicPilot | null> => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = getPublicClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("pilot_directory").select(PUBLIC_PILOT_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    console.error("[pilot profile] could not load pilot", error.message);
    return null;
  }
  const pilot = data as unknown as PublicPilot | null;
  return pilot && !isTestName(pilot.business_name) ? pilot : null;
});

const loadWork = cache((id: string) => loadPortfolio(id));

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const pilot = await loadPilot(params.id);
  // Not found here (before the page starts streaming) so visitors and search engines get a real 404.
  if (!pilot) notFound();
  const market = getMarket(pilot.country_code);
  const work = await loadWork(pilot.id);
  const where = `${pilot.city}${market ? `, ${market.name}` : ""}`;
  return {
    title: `${pilot.business_name}: drone pilot in ${where}`,
    description: `See photos and video of past drone jobs by ${pilot.business_name}, a ${
      pilot.certification_level
    } drone pilot in ${where}. Request a free quote.`,
    alternates: { canonical: `/pilots/${pilot.id}` },
    // Profiles with no work yet are thin pages: keep them out of search results.
    robots: work.length > 0 ? undefined : { index: false, follow: true },
  };
}

export default async function PilotProfilePage({ params }: { params: { id: string } }) {
  const pilot = await loadPilot(params.id);
  if (!pilot) notFound();
  const [work, labels] = await Promise.all([loadWork(pilot.id), loadPaperLabels(pilot.id)]);
  const market = getMarket(pilot.country_code);
  const services = (pilot.specialties ?? []).map((slug) => getService(slug)?.shortName ?? slug);

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-96" aria-hidden="true">
        <HeroBackdrop tone="amber" />
      </div>
      <div className="container-page relative pb-12 pt-6 lg:py-14">
        <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
          <Link href="/pilots" className="prose-link">
            Pilot roster
          </Link>{" "}
          <span aria-hidden="true">/</span> {pilot.business_name}
        </nav>

        <div className="mt-4 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="readout text-xs font-semibold text-slate-400">
              <span aria-hidden="true">{market?.flag}</span> {market ? `${market.regulatorShort} · ` : ""}Commercial
              operator
              {pilot.is_pro ? <span className="text-amber-300"> · ★ Pro</span> : null}
            </p>
            <h1 className="mt-2 text-[2.125rem] font-extrabold leading-[1.1] tracking-tight text-white sm:text-4xl">
              {pilot.business_name}
            </h1>
            <p className="mt-2 text-base text-slate-300">
              {pilot.city}
              {market ? `, ${market.name}` : ""} · {pilot.certification_level}
              {pilot.is_verified ? " · ✓ Verified" : ""}
            </p>
          </div>
          <Link href={quoteHref(pilot)} data-primary-cta className="btn-primary w-full !min-h-[56px] sm:w-auto">
            Request a free quote
          </Link>
        </div>

        <section aria-labelledby="work-title" className="mt-8">
          <p className="eyebrow eyebrow-amber">Past work</p>
          <h2 id="work-title" className="mt-2 text-xl font-bold text-white">
            {work.length > 0 ? "Photos and video from past jobs" : "No photos added yet"}
          </h2>
          {work.length > 0 ? (
            <>
              <p className="mb-4 mt-2 text-sm text-slate-400">
                Shared by the pilot and watermarked by Hire a Drone. Tap to see it full size.
              </p>
              <PortfolioGallery items={work} businessName={pilot.business_name} />
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-400">
              This pilot has not shared photos yet. Request a quote and ask for examples of similar jobs.
            </p>
          )}
        </section>

        <section className="card mt-8 p-5" aria-label="Licence and gear">
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="readout-label">Licence tier</dt>
              <dd className="mt-0.5 text-sm font-semibold text-brand-200">{pilot.certification_level}</dd>
            </div>
            <div>
              <dt className="readout-label">Insurance</dt>
              <dd className="mt-0.5 text-sm font-semibold text-white">
                {pilot.has_commercial_insurance ? "Commercial cover" : "Ask the pilot"}
              </dd>
            </div>
            <div>
              <dt className="readout-label">Range</dt>
              <dd className="readout mt-0.5 text-sm font-semibold normal-case text-white">
                {pilot.travel_radius_km ?? 50} km from {pilot.city}
              </dd>
            </div>
            <div>
              <dt className="readout-label">Drone gear</dt>
              <dd className="mt-0.5 text-sm text-slate-200">{pilot.drone_models || "On request"}</dd>
            </div>
          </dl>
          {(labels.hasCertificate || labels.hasInsuranceProof) && (
            <div className="mt-4 border-t border-dashed border-slate-800 pt-4">
              <ul className="flex flex-wrap gap-2">
                {labels.hasCertificate && (
                  <li className="badge border-brand-400/40 bg-brand-500/10 text-brand-200">Operator certificate added</li>
                )}
                {labels.hasInsuranceProof && (
                  <li className="badge border-brand-400/40 bg-brand-500/10 text-brand-200">Proof of insurance added</li>
                )}
              </ul>
              <p className="mt-2 text-xs text-slate-400">
                Added by the pilot, not checked by Hire a Drone. Details come with their quote.
              </p>
            </div>
          )}
          {services.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-1.5 border-t border-dashed border-slate-800 pt-4">
              {services.map((name) => (
                <li key={name} className="rounded-md border border-slate-800 bg-slate-950/50 px-2 py-0.5 text-sm text-slate-300">
                  {name}
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="mt-6 text-sm text-slate-400">
          Requesting a quote is free. Licensed pilots near your site send you their price and you choose who
          to hire.
        </p>
      </div>
    </div>
  );
}
