import type { Metadata } from "next";
import JoinForm from "@/components/JoinForm";
import { MARKET_LIST, getMarket } from "@/config/markets";
import { SITE } from "@/config/site";

export const metadata: Metadata = {
  title: "Join as a Founding Drone Pilot (0% Commission)",
  description: `Claim 1 of ${SITE.foundingSpotsPerCountry} Founding Pilot spots per country. Free listing, 0% commission, commercial drone job briefs sent straight to your inbox.`,
  alternates: { canonical: "/join" },
};

const BENEFITS = [
  {
    title: "0% commission, for life",
    body: "Founding Pilots never pay commission. Clients agree the price with you and pay you directly.",
  },
  {
    title: "Leads inside your radius",
    body: "We geocode your base and only send you briefs your travel radius covers.",
  },
  {
    title: "Direct client contact",
    body: "Every alert includes the client's name, email and phone. No bidding credits, no middleman.",
  },
];

const PRO_FEATURES = [
  "Pro Verified badge on your directory profile",
  "Priority Dispatch: your alerts go out first on every matching brief",
  "Top placement in country and city listings",
  "Manual document check of your licence and insurance certificate",
];

export default function JoinPage({
  searchParams,
}: {
  searchParams?: { country?: string };
}) {
  const initialCountry = getMarket(searchParams?.country)?.code ?? "uk";
  const proIsExternal = /^https?:\/\//.test(SITE.proUpgradeUrl);

  return (
    <div className="container-page py-10 lg:py-14">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.25fr]">
        <div>
          <p className="eyebrow">2-minute pilot onboarding</p>
          <h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
            Claim 1 of {SITE.foundingSpotsPerCountry} Founding Pilot Spots per Country
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            {SITE.name} sends commercial inspection, survey and aerial media briefs to licensed,
            insured pilots. Listing is free. You keep 100% of every job.
          </p>

          <ul className="mt-8 space-y-4">
            {BENEFITS.map((benefit) => (
              <li key={benefit.title} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-sm text-emerald-300">
                  ✓
                </span>
                <div>
                  <p className="font-semibold text-white">{benefit.title}</p>
                  <p className="text-sm text-slate-400">{benefit.body}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-8 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <p className="text-sm font-semibold text-white">Markets now open</p>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-slate-300">
              {MARKET_LIST.map((market) => (
                <li key={market.code}>
                  <span aria-hidden="true">{market.flag}</span> {market.name}
                  <span className="block text-xs text-slate-500">{market.regulatorShort}</span>
                </li>
              ))}
            </ul>
          </div>

          <section
            id="pro"
            className="mt-8 scroll-mt-24 rounded-2xl border border-brand-500/30 bg-brand-500/5 p-5"
          >
            <p className="eyebrow">Optional upgrade</p>
            <h2 className="mt-2 text-xl font-bold text-white">Pro Verified / Priority Dispatch</h2>
            <p className="mt-2 text-sm text-slate-300">
              Your Founding listing stays free. Pro is an optional upgrade for pilots who want to
              be first in line.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-slate-300">
              {PRO_FEATURES.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <span className="text-brand-300">★</span>
                  {feature}
                </li>
              ))}
            </ul>
            {proIsExternal ? (
              <a
                href={SITE.proUpgradeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary mt-5"
              >
                Upgrade to Pro Verified
              </a>
            ) : (
              <p className="mt-5 text-sm text-slate-400">
                Claim your free spot first. Founding Pilots are invited to upgrade by email, and
                you can ask for Pro at any time by replying to your welcome email.
              </p>
            )}
          </section>
        </div>

        <div>
          <JoinForm initialCountry={initialCountry} />
        </div>
      </div>
    </div>
  );
}
