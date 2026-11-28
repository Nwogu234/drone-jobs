import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import HeroBackdrop from "@/components/HeroBackdrop";
import { getMarket } from "@/config/markets";
import { getService } from "@/config/services";
import { SITE } from "@/config/site";
import { FOUNDER_OFFER, commissionFreeUntil } from "@/lib/outreach";
import { prospectFromToken } from "@/lib/outreach-db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your draft pilot profile",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ClaimPage({ params }: { params: { token: string } }) {
  const token = decodeURIComponent(params.token);
  const prospect = await prospectFromToken(token).catch(() => null);
  if (!prospect) notFound();

  const market = getMarket(prospect.country_code);
  const services = prospect.specialties.map((slug) => getService(slug)?.shortName ?? slug);
  const claimed = prospect.status === "claimed";

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[28rem]" aria-hidden="true">
        <HeroBackdrop tone="amber" />
      </div>
      <div className="container-page relative max-w-3xl py-8 lg:py-14">
        <p className="eyebrow eyebrow-amber">Draft profile · not public</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          {claimed ? `${prospect.business_name} is claimed` : `We drafted a profile for ${prospect.business_name}`}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-300">
          {claimed
            ? "This profile is now a live listing. Job briefs go to the email address used to claim it."
            : `Only you can see this page. Nobody else can find this draft, and clients cannot contact you through it until you claim it. Claim it to go live, or delete it and we will not contact you again.`}
        </p>

        <section className="card mt-8 overflow-hidden">
          <p className="panel-head">
            <span>Licence card · draft</span>
            <span className="text-slate-500">{market?.regulatorShort}</span>
          </p>
          <dl className="grid gap-x-6 gap-y-4 p-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Business</dt>
              <dd className="font-semibold text-white">{prospect.business_name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Base</dt>
              <dd className="text-slate-100">
                {[prospect.city, prospect.region].filter(Boolean).join(", ") || "Not found"} {market?.flag}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-slate-500">Services</dt>
              <dd className="text-slate-100">{services.length ? services.join(" · ") : "Not found yet"}</dd>
            </div>
            {prospect.summary && (
              <div className="sm:col-span-2">
                <dt className="text-slate-500">About</dt>
                <dd className="whitespace-pre-line text-slate-200">{prospect.summary}</dd>
              </div>
            )}
            {prospect.website && (
              <div>
                <dt className="text-slate-500">Website</dt>
                <dd className="truncate text-slate-100">{prospect.website_domain ?? prospect.website}</dd>
              </div>
            )}
            {prospect.licence_ref && (
              <div>
                <dt className="text-slate-500">Public licence record</dt>
                <dd className="readout text-slate-100">{prospect.licence_ref}</dd>
              </div>
            )}
          </dl>
          <div className="border-t border-slate-800 px-5 py-4 text-xs text-slate-500">
            Built only from information your business published:{" "}
            {prospect.sources.length
              ? prospect.sources.map((url, i) => (
                  <span key={url}>
                    {i > 0 && ", "}
                    <span className="break-all">{url.replace(/^https?:\/\//, "")}</span>
                  </span>
                ))
              : "your website and public business registers"}
            .
          </div>
        </section>

        {!claimed && (
          <>
            <section className="mt-6 rounded-2xl border border-amber-400/40 bg-amber-400/5 p-5">
              <p className="eyebrow eyebrow-amber">Founder offer</p>
              <ul className="mt-3 space-y-2 text-sm text-slate-200">
                <li>
                  <strong className="text-white">No commission on any job for {FOUNDER_OFFER.commissionFreeYears} years</strong>{" "}
                  (until {commissionFreeUntil()}). Clients pay you directly.
                </li>
                <li>
                  <strong className="text-white">{FOUNDER_OFFER.founderCredits} free founder credits</strong> to quote on
                  your first jobs.
                </li>
                <li>Founding Pilot badge. {SITE.foundingSpotsPerCountry} spots per country.</li>
              </ul>
            </section>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link
                href={`/join?claim=${encodeURIComponent(token)}#join-form`}
                className="btn-amber !min-h-[52px] flex-1"
              >
                Claim and finish my profile
              </Link>
              <form method="post" action="/api/claim/remove" className="flex-1">
                <input type="hidden" name="t" value={token} />
                <button type="submit" className="btn-secondary !min-h-[52px] w-full">
                  Delete this draft
                </button>
              </form>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Claiming takes 2 minutes: check the details, add your licence number and confirm your insurance.
              Deleting removes everything we hold about your business, except a do-not-contact note so we never email
              you again.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
