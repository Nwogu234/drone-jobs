import Link from "next/link";
import type { Metadata } from "next";
import HeroBackdrop from "@/components/HeroBackdrop";
import SiteTour, { TourButton, type TourStep } from "@/components/guide/SiteTour";
import JoinForm from "@/components/JoinForm";
import RiskFreePromise from "@/components/RiskFreePromise";
import {
  FOUNDING_WELCOME_CREDITS,
  MARKET_PRICING,
  PRO_MONTHLY_CREDITS,
  REFERRAL_WELCOME_BONUS,
  formatAmount,
} from "@/config/credits";
import { MARKET_LIST, getMarket } from "@/config/markets";
import { SITE } from "@/config/site";
import { isServiceSlug } from "@/config/services";
import type { ClaimPrefill } from "@/components/JoinForm";
import { prospectFromToken } from "@/lib/outreach-db";
import { REFERRAL_CODE_SHAPE } from "@/lib/referral-code";

export const metadata: Metadata = {
  title: "Join as a Founding Drone Pilot (0% Commission)",
  description: `Claim 1 of ${SITE.foundingSpotsPerCountry} Founding Pilot spots per country. Free listing, 0% commission, commercial drone job briefs sent straight to your inbox.`,
  alternates: { canonical: "/join" },
};

const BENEFITS = [
  {
    title: "No commission for 5 years",
    body: "Founding Pilots pay no commission on any job for 5 years. Clients agree the price with you and pay you directly.",
  },
  {
    title: "Leads inside your radius",
    body: "We geocode your base and only send you briefs your travel radius covers.",
  },
  {
    title: "Free credits to start",
    body: `Founding Pilots get ${FOUNDING_WELCOME_CREDITS} free credits, enough for about 5 quotes. Seeing jobs is always free; you spend credits only when you quote.`,
  },
  {
    title: "Alerts the second a job lands",
    body: "Jobs reach you by email, WhatsApp and phone notification. Only 5 pilots quote per job, so speed wins.",
  },
  {
    title: "Low-risk quoting",
    body: `If the client never chooses anyone, half your quote credits come back automatically. Good reviews and inviting pilots earn you free credits.`,
  },
];

/** First-visit tour of the join page. Targets are `data-guide` marks below. */
const JOIN_TOUR: TourStep[] = [
  {
    target: '[data-guide="join-form"]',
    title: "Step 1: list yourself, free",
    body: "Your country, licence, base and the jobs you do. About 2 minutes. Your listing card fills in as you type.",
  },
  {
    target: '[data-guide="join-benefits"]',
    title: "Step 2: jobs come to you",
    body: "When a client near you sends a job, we alert you by email, and by WhatsApp or phone if you like. Seeing jobs is always free.",
  },
  {
    target: '[data-guide="join-benefits"]',
    title: "Step 3: quote with credits, get paid direct",
    body: `You start with ${FOUNDING_WELCOME_CREDITS} free credits. A quote spends a few. The client contacts you, agrees the price and pays you. Founding Pilots pay no commission.`,
  },
  {
    target: '[data-guide="join-pro"]',
    title: "Pro is optional",
    body: "Your free listing works on its own. Pro adds monthly credits and first place in line. You can decide later, from your pilot desk.",
  },
];

const PRO_FEATURES = [
  `${PRO_MONTHLY_CREDITS} credits included every month`,
  "Pro Verified badge on your directory profile",
  "Priority Dispatch: your alerts go out first on every matching brief",
  "Top placement in country and city listings",
  "Manual document check of your licence and insurance certificate",
];

async function loadClaim(
  token: string | undefined,
  jobToken: string | undefined,
): Promise<{ claim: ClaimPrefill; country: string | null } | null> {
  if (!token) return null;
  const prospect = await prospectFromToken(token).catch(() => null);
  if (!prospect || prospect.status === "claimed") return null;
  return {
    country: prospect.country_code,
    claim: {
      token,
      // Checked again on the server when the form is sent.
      jobToken: jobToken && jobToken.length <= 120 ? jobToken : undefined,
      businessName: prospect.business_name,
      email: prospect.business_email ?? "",
      city: prospect.city ?? "",
      specialties: prospect.specialties.filter(isServiceSlug),
      portfolioUrl: prospect.website ?? "",
    },
  };
}

export default async function JoinPage({
  searchParams,
}: {
  searchParams?: { country?: string; claim?: string; job?: string; ref?: string };
}) {
  const ref = REFERRAL_CODE_SHAPE.test(String(searchParams?.ref ?? "").toLowerCase())
    ? String(searchParams?.ref).toLowerCase()
    : undefined;
  const claimed = await loadClaim(searchParams?.claim, searchParams?.job);
  const initialCountry = getMarket(claimed?.country ?? searchParams?.country)?.code ?? "uk";
  const proIsExternal = /^https?:\/\//.test(SITE.proUpgradeUrl);

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[32rem]" aria-hidden="true">
        <HeroBackdrop tone="amber" />
      </div>
    <div className="container-page relative pb-10 pt-6 lg:py-14">
      <div className="grid gap-6 lg:grid-cols-[1fr_1.25fr] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-0">
        {/* First screen on a phone: headline, one line, one button. */}
        <div className="lg:col-start-1 lg:row-start-1">
          <p className="eyebrow eyebrow-amber hidden sm:block">Pilot onboarding · 2 minutes</p>
          <h1 className="text-[2.125rem] font-extrabold leading-[1.1] tracking-tight text-white sm:mt-3 sm:text-4xl">
            <span className="sm:hidden">
              Claim 1 of {SITE.foundingSpotsPerCountry}
              <br />
              Founding Pilot
              <br />
              spots
            </span>
            <span className="hidden sm:inline">
              Claim 1 of {SITE.foundingSpotsPerCountry} Founding Pilot Spots per Country
            </span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-300 sm:hidden">
            {SITE.foundingSpotsPerCountry} free spots per country. 0% commission. You keep 100%.
          </p>
          <p className="mt-4 hidden text-base leading-relaxed text-slate-300 sm:block">
            {SITE.name} sends commercial inspection, survey and aerial media briefs to licensed,
            insured pilots. Listing is free. You keep 100% of every job.
          </p>
          <a href="#join-form" data-primary-cta className="btn-amber mt-5 w-full !min-h-[56px] lg:hidden">
            Claim my free spot
          </a>
          <TourButton id="join" className="mt-3 text-slate-400">
            New here? See how it works for pilots
          </TourButton>
          <p className="mt-4 text-sm text-slate-400">
            Not certified yet?{" "}
            <Link href="/guides/how-to-start-a-drone-business" className="prose-link">
              Read our drone business blueprint
            </Link>{" "}
            and the step-by-step certification checklist for your country.
          </p>
        </div>

        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1" data-guide="join-form">
          {ref && (
            <p className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
              A pilot invited you. Join below and you get {REFERRAL_WELCOME_BONUS} extra credits with your first top-up.
            </p>
          )}
          <JoinForm initialCountry={initialCountry} claim={claimed?.claim} referralCode={ref} />
        </div>

        <div className="lg:col-start-1 lg:row-start-2">
          <ul className="space-y-4 lg:mt-8" data-guide="join-benefits">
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

          <div className="card mt-8 overflow-hidden">
            <p className="panel-head">
              <span className="flex items-center gap-2">
                <span className="dj-blink h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                Markets open
              </span>
              <span className="text-slate-500">{SITE.foundingSpotsPerCountry} spots each</span>
            </p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2 p-5 text-sm text-slate-300">
              {MARKET_LIST.map((market) => (
                <li key={market.code}>
                  <span aria-hidden="true">{market.flag}</span> {market.name}
                  <span className="readout block text-[11px] text-slate-500">{market.regulatorShort}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8">
            <RiskFreePromise />
          </div>

          <section
            id="pro"
            data-guide="join-pro"
            className="mt-8 scroll-mt-24 rounded-2xl border border-brand-500/30 bg-brand-500/5 p-5"
          >
            <p className="eyebrow">Optional upgrade</p>
            <h2 className="mt-2 text-xl font-bold text-white">Pro Verified / Priority Dispatch</h2>
            <p className="mt-2 text-sm text-slate-300">
              Your Founding listing stays free. Pro is an optional upgrade at{" "}
              {formatAmount(MARKET_PRICING[initialCountry].proMonthly, initialCountry)}/month for
              pilots who want to be first in line.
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
                Claim your free spot first, then upgrade to Pro from your pilot desk (the private
                link in your welcome email) whenever you like.
              </p>
            )}
          </section>
        </div>

      </div>
    </div>
      <SiteTour
        id="join"
        tone="amber"
        steps={JOIN_TOUR}
        offer={{
          title: "How it works for pilots",
          body: "A 30-second tour: list yourself, get job alerts, quote and get paid.",
        }}
      />
    </div>
  );
}
