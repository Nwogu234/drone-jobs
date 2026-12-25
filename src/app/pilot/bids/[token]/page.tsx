import type { Metadata } from "next";
import Link from "next/link";
import AutoBidSettings, { type RuleDraft } from "@/components/AutoBidSettings";
import BuyCredits from "@/components/BuyCredits";
import RiskFreePromise from "@/components/RiskFreePromise";
import JobAlertsPrompt from "@/components/JobAlertsPrompt";
import DeskStartHere from "@/components/guide/DeskStartHere";
import LaunchOffer from "@/components/LaunchOffer";
import EmailAlertsToggle from "@/components/EmailAlertsToggle";
import PilotPapers from "@/components/PilotPapers";
import PortfolioManager from "@/components/PortfolioManager";
import WhatsAppAlertsToggle from "@/components/WhatsAppAlertsToggle";
import {
  CREDIT_PACKS,
  JOB_CREDIT_EXPIRY_MONTHS,
  LAUNCH_OFFER_MONTHS,
  launchOfferDeadline,
  PRO_MONTHLY_CREDITS,
  QUOTE_COST,
  quoteCost,
  formatAmount,
  marketPricing,
} from "@/config/credits";
import { CERTIFICATE_EXPECTED, CERTIFICATE_HINT } from "@/config/papers";
import { isExpired, loadPapers, papersDraft } from "@/lib/papers";
import { creditBalance, expireCredits } from "@/lib/credits";
import { isPortfolioConfigured, listPilotMedia } from "@/lib/portfolio";
import { referralCodeFor, referralUrl, riskFreeSummary } from "@/lib/risk-free";
import { getProRenewal, isStripeConfigured } from "@/lib/stripe";
import { businessWhatsAppNumber } from "@/lib/whatsapp";
import { getMarket } from "@/config/markets";
import { SERVICES, getPriceRange, getService, isServiceSlug, URGENCY_OPTIONS } from "@/config/services";
import { formatBidPrice, pilotFromToken } from "@/lib/bids";
import { briefReference } from "@/lib/brief-text";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import type { Bid, JobBrief, PilotBidRule } from "@/lib/types";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  title: "Automatic bids",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(
    new Date(value),
  );
}

function ExpiredLink() {
  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center py-16">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <p className="readout-label">Link not recognised</p>
        <h1 className="mt-2 text-2xl font-bold text-white">This link has expired</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Private links stop working when a newer one is sent. Ask for a fresh link and we will
          email it to the address you signed up with.
        </p>
        <Link href="/pilot/bids" className="btn-primary mt-6">
          Email me a new link
        </Link>
      </div>
    </div>
  );
}

export default async function PilotBidsPage({
  params,
  searchParams,
}: {
  params: { token: string };
  searchParams?: { paid?: string };
}) {
  let supabase;
  try {
    supabase = getServiceClient();
  } catch (error) {
    if (error instanceof ConfigError) return <ExpiredLink />;
    throw error;
  }
  const pilot = await pilotFromToken(supabase, params.token);
  if (!pilot) return <ExpiredLink />;
  const market = getMarket(pilot.country_code);
  if (!market) return <ExpiredLink />;
  const proRenewal =
    pilot.is_pro && pilot.stripe_subscription_id && !pilot.pro_until ? await getProRenewal(pilot.stripe_subscription_id) : null;

  const [{ data: ruleRows }, { data: bidRows }] = await Promise.all([
    supabase.from("pilot_bid_rules").select("*").eq("pilot_id", pilot.id),
    supabase
      .from("bids")
      .select("*")
      .eq("pilot_id", pilot.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  const rules = (ruleRows ?? []) as PilotBidRule[];
  const expiry = await expireCredits(supabase, pilot.id).catch(() => null);
  const balance = await creditBalance(supabase, pilot.id).catch(() => 0);
  const nextExpiry = expiry?.upcoming[0];
  const expiringCredits = Math.min(balance, expiry?.upcoming.reduce((sum, u) => sum + u.credits, 0) ?? 0);
  const [riskFree, referralCode] = await Promise.all([
    riskFreeSummary(supabase, pilot.id).catch(() => null),
    referralCodeFor(supabase, pilot.id).catch(() => null),
  ]);
  const [media, papers] = await Promise.all([
    listPilotMedia(supabase, pilot.id).catch(() => null),
    loadPapers(supabase, pilot.id).catch(() => undefined),
  ]);
  // What makes a profile look finished to a client. All of it is optional.
  const profileParts = [
    { label: "photos of your work", done: (media?.length ?? 0) > 0, href: "#portfolio" },
    ...(CERTIFICATE_EXPECTED.includes(market.code) || papers?.certificate_number
      ? [{ label: "your operator certificate", done: Boolean(papers?.certificate_number), href: "#papers" }]
      : []),
    {
      label: "proof of insurance",
      done: Boolean(papers?.proof_path) && !isExpired(papers?.insurance_expires_on),
      href: "#papers",
    },
  ];
  const pricing = marketPricing(pilot.country_code);
  const launchDeadline = launchOfferDeadline(pilot);
  const bids = (bidRows ?? []) as Bid[];
  const briefIds = bids.map((b) => b.brief_id);
  const { data: briefRows } = briefIds.length
    ? await supabase.from("job_briefs").select("id, service_slug, job_location_query, created_at").in("id", briefIds)
    : { data: [] };
  const briefsById = new Map(
    ((briefRows ?? []) as Pick<JobBrief, "id" | "service_slug" | "job_location_query">[]).map((b) => [b.id, b]),
  );

  // The pilot's own services first, then the rest.
  const slugs = [
    ...pilot.specialties.filter(isServiceSlug),
    ...Object.keys(SERVICES).filter((s) => !pilot.specialties.includes(s)),
  ].filter(isServiceSlug);
  const allUrgencies = URGENCY_OPTIONS.map((u) => u.value as string);
  const drafts: RuleDraft[] = slugs.map((slug) => {
    const rule = rules.find((r) => r.service_slug === slug);
    const suggested = getPriceRange(slug, market.code);
    return {
      service_slug: slug,
      name: SERVICES[slug].shortName,
      isSpecialty: pilot.specialties.includes(slug),
      suggested,
      is_active: rule?.is_active ?? false,
      price_from: rule ? String(rule.price_from || "") : String(suggested.from),
      price_to: rule ? (rule.price_to ? String(rule.price_to) : "") : String(suggested.to),
      max_distance_km: rule?.max_distance_km ? String(rule.max_distance_km) : "",
      urgencies: rule?.urgencies?.length ? rule.urgencies : allUrgencies,
      message: rule?.message ?? "",
      credits: quoteCost(slug),
    };
  });

  return (
    <div className="container-page py-8 lg:py-14">
      <p className="eyebrow">Pilot desk · {pilot.business_name}</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
        Your pilot desk
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-300">
        Everything for winning jobs is on this page: your job alerts, your credits, your automatic
        bids, your work and your certificate details. New here? Work down the list below.
      </p>

      <DeskStartHere
        className="mt-6"
        alertsOn={!pilot.email_alerts_off_at || Boolean(pilot.whatsapp_opt_in)}
        whatsappOn={Boolean(pilot.whatsapp_opt_in)}
        autoBidsOn={rules.some((r) => r.is_active)}
        hasQuoted={bids.length > 0}
        credits={balance}
        cheapestQuote={Math.min(...Object.values(QUOTE_COST))}
        hasWork={(media?.length ?? 0) > 0}
        profileParts={profileParts}
      />

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <div id="auto-bids" data-guide="desk-bids" className="scroll-mt-24">
        <p className="eyebrow eyebrow-amber">Automatic bids</p>
        <h2 className="mt-2 text-xl font-bold text-white">Quote before anyone else, without lifting a finger</h2>
        <p className="mb-5 mt-2 text-sm leading-relaxed text-slate-300">
          Set your usual price once. When a client sends a brief that fits, your quote is on their
          screen the moment they press send, before anyone replying by hand. A quote only spends
          credits when it is actually sent, and you get the client&apos;s details to follow up.
        </p>
        <AutoBidSettings
          token={params.token}
          currency={market.currency}
          radiusKm={pilot.travel_radius_km ?? 50}
          drafts={drafts}
          urgencyOptions={URGENCY_OPTIONS.map((u) => ({ value: u.value, label: u.label }))}
          weeklyCap={pilot.auto_bid_weekly_cap ?? null}
        />
        </div>

        <aside className="order-first space-y-4 lg:order-none">
          <div id="credits" data-guide="desk-credits" className="card scroll-mt-24 p-5">
            <p className="readout-label !text-amber-300">Credits</p>
            <p className="mt-1 text-4xl font-extrabold text-white">{balance}</p>
            {nextExpiry && expiringCredits > 0 && (
              <p className="mt-2 text-sm text-amber-200">
                {Math.min(nextExpiry.credits, balance)} job credits expire on{" "}
                {new Date(nextExpiry.expiresAt).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
                . Use them on quotes before then.
              </p>
            )}
            {searchParams?.paid && (
              <p className="mt-2 text-sm text-emerald-300">
                Payment received. If your balance has not changed yet, refresh in a few seconds.
              </p>
            )}
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              A quote costs{" "}
              {Array.from(new Set(Object.values(QUOTE_COST)))
                .sort((a, b) => a - b)
                .join(", ")}{" "}
              credits depending on the size of the job (bigger jobs cost more; each job alert shows its cost). Automatic bids
              only spend credits when a quote is sent. If the client hasn&apos;t hired anyone 14 days after your quote,
              half the credits come back automatically (they last 30 days). Credits from job for
              credits last {JOB_CREDIT_EXPIRY_MONTHS} months. Expiring credits are spent first; welcome credits and bought
              credits never expire.
            </p>
            <div className="mt-4">
              <BuyCredits
                token={params.token}
                stripeReady={isStripeConfigured()}
                packs={CREDIT_PACKS.map((p, i) => ({
                  id: p.id,
                  credits: p.credits,
                  price: formatAmount(pricing.packs[i], pilot.country_code),
                }))}
                pro={
                  pilot.pro_until
                    ? undefined
                    : { price: formatAmount(pricing.proMonthly, pilot.country_code), credits: PRO_MONTHLY_CREDITS }
                }
                isPro={Boolean(pilot.is_pro && pilot.stripe_customer_id && !pilot.pro_until)}
              />
              {proRenewal && (
                <p className="mt-3 text-sm text-amber-200">
                  {proRenewal.state === "renews"
                    ? `Pro Verified is active. It renews on ${longDate(proRenewal.date)}.`
                    : `Pro Verified is active until ${longDate(proRenewal.date)}. Renewal is off, so you will not be charged again.`}
                </p>
              )}
              {pilot.pro_until && (
                <p className="mt-3 text-sm text-amber-200">
                  Pro Verified until{" "}
                  {new Date(pilot.pro_until).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}{" "}
                  (Founders&apos; launch deal), with {PRO_MONTHLY_CREDITS} credits each month.
                </p>
              )}
            </div>
          </div>
          <RiskFreePromise compact />
          {(riskFree || referralCode) && (
            <div className="card p-5 text-sm">
              <p className="readout-label !text-emerald-300">Free credits so far</p>
              {riskFree && (
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <dt className="text-xs text-slate-400">Refunded</dt>
                    <dd className="text-xl font-bold text-white">{riskFree.refunded}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">From reviews</dt>
                    <dd className="text-xl font-bold text-white">{riskFree.earnedReviews}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">From invites</dt>
                    <dd className="text-xl font-bold text-white">{riskFree.earnedReferrals}</dd>
                  </div>
                </dl>
              )}
              {referralCode && (
                <div className="mt-4">
                  <label htmlFor="invite-link" className="text-xs text-slate-400">
                    Your invite link. Send it to pilots you know
                    {riskFree && riskFree.invited > 0
                      ? ` (${riskFree.invited} joined, ${riskFree.invitedPaid} topped up)`
                      : ""}
                    :
                  </label>
                  <input
                    id="invite-link"
                    readOnly
                    className="input mt-1 font-mono text-xs"
                    value={referralUrl(referralCode)}
                  />
                </div>
              )}
            </div>
          )}
          {launchDeadline && isStripeConfigured() && (
            <LaunchOffer
              token={params.token}
              deadline={launchDeadline}
              price={formatAmount(pricing.proMonthly, pilot.country_code)}
              months={LAUNCH_OFFER_MONTHS}
              creditsPerMonth={PRO_MONTHLY_CREDITS}
              stripeReady={isStripeConfigured()}
            />
          )}
          <div id="alerts" data-guide="desk-alerts" className="scroll-mt-24 space-y-4">
            <JobAlertsPrompt token={params.token} />
            <EmailAlertsToggle token={params.token} initialOn={!pilot.email_alerts_off_at} />
            <WhatsAppAlertsToggle
              token={params.token}
              initialOn={Boolean(pilot.whatsapp_opt_in)}
              phone={pilot.whatsapp_phone}
              businessNumber={businessWhatsAppNumber()}
            />
          </div>
          <div data-guide="desk-history" className="card p-5">
            <p className="readout-label">Your bids</p>
            {bids.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">
                No automatic bids yet. Switch a service on and your quotes will show here.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-800">
                {bids.map((bid) => {
                  const brief = briefsById.get(bid.brief_id);
                  return (
                    <li key={bid.id} className="py-2.5 text-sm">
                      <p className="font-semibold text-white">
                        {getService(brief?.service_slug)?.shortName ?? "Job"} in{" "}
                        {brief?.job_location_query ?? "a nearby site"}
                      </p>
                      <p className="text-slate-400">
                        {formatBidPrice(bid.price_from, bid.price_to, pilot.country_code)} ·{" "}
                        {bid.credits_spent ? `${bid.credits_spent} credits · ` : ""}
                        {formatDate(bid.created_at)} UTC ·{" "}
                        <span className="readout text-xs">{briefReference(bid.brief_id)}</span>
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="card p-5 text-sm leading-relaxed text-slate-400">
            <p className="readout-label">About this page</p>
            <p className="mt-2">
              This link is private to you, so bookmark it and do not share it. Anyone with the link
              can change your quotes. Lost it? Ask for a new one on the{" "}
              <Link href="/pilot/bids" className="prose-link">
                automatic bids page
              </Link>
              . Your old link keeps working until you open the new one.
            </p>
          </div>
        </aside>
      </div>

      <div className="mt-8">
        <PilotPapers
          token={params.token}
          initial={papersDraft(papers)}
          certificateHint={CERTIFICATE_HINT[market.code]}
          enabled={papers !== undefined}
        />
      </div>

      <div className="mt-8">
        <PortfolioManager
          token={params.token}
          pilotId={pilot.id}
          businessName={pilot.business_name}
          isListed={Boolean(pilot.is_verified)}
          enabled={isPortfolioConfigured() && media !== null}
          initialItems={(media ?? []).map((m) => ({
            id: m.id,
            kind: m.kind,
            url: m.url,
            thumb_url: m.thumb_url,
            caption: m.caption,
            service_slug: m.service_slug,
            duration_s: m.duration_s,
            hidden: Boolean(m.hidden_at),
          }))}
        />
      </div>
    </div>
  );
}

function longDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
}
