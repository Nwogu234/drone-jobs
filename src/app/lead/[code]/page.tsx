import type { Metadata } from "next";
import Link from "next/link";
import JobAlertsPrompt from "@/components/JobAlertsPrompt";
import LaunchOffer from "@/components/LaunchOffer";
import CreditJobOffer from "@/components/CreditJobOffer";
import TakeFreeJob from "@/components/TakeFreeJob";
import JobTicket from "@/components/JobTicket";
import LeadQuote from "@/components/LeadQuote";
import {
  CREDIT_PACKS,
  JOB_CREDIT_BONUS,
  LAUNCH_OFFER_MONTHS,
  MAX_QUOTES_PER_JOB,
  PRO_MONTHLY_CREDITS,
  launchOfferDeadline,
  formatAmount,
  marketPricing,
  quoteCost,
  REFUND_AFTER_DAYS,
  REVIEW_REWARD_CREDITS,
} from "@/config/credits";
import { getMarket } from "@/config/markets";
import { getPriceRange, getService, isServiceSlug, urgencyLabel } from "@/config/services";
import { formatBidPrice } from "@/lib/bids";
import { briefReference, countryName } from "@/lib/brief-text";
import { creditBalance, readLeadCode } from "@/lib/credits";
import { haversineKm } from "@/lib/geo";
import { isStripeConfigured } from "@/lib/stripe";
import { getServiceClient } from "@/lib/supabase";
import type { Bid, JobBrief, Pilot, PilotBidRule } from "@/lib/types";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  title: "Quote on this job",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function Gone({ text }: { text: string }) {
  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center py-16">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <p className="readout-label">Job link</p>
        <h1 className="mt-2 text-2xl font-bold text-white">{text}</h1>
        <Link href="/pilot/bids" className="btn-secondary mt-6">
          Go to my pilot desk
        </Link>
      </div>
    </div>
  );
}

export default async function LeadPage({
  params,
  searchParams,
}: {
  params: { code: string };
  searchParams?: { paid?: string };
}) {
  const lead = readLeadCode(params.code);
  if (!lead) return <Gone text="This job link is not valid" />;
  const supabase = getServiceClient();
  const [{ data: briefRow }, { data: pilotRow }, { data: bidRows }] = await Promise.all([
    supabase.from("job_briefs").select("*").eq("id", lead.briefId).maybeSingle(),
    supabase.from("pilots").select("*").eq("id", lead.pilotId).maybeSingle(),
    supabase.from("bids").select("*").eq("brief_id", lead.briefId),
  ]);
  if (!briefRow || !pilotRow) return <Gone text="This job is no longer available" />;
  const brief = briefRow as JobBrief;
  const pilot = pilotRow as Pilot;
  const bids = (bidRows ?? []) as Bid[];
  const mine = bids.find((b) => b.pilot_id === pilot.id) ?? null;
  const market = getMarket(brief.country_code);
  const service = getService(brief.service_slug);
  const cost = quoteCost(brief.service_slug);
  const freeJob = brief.credit_job_kind === "free" && brief.credit_job_status !== "cancelled";
  const creditJob = brief.credit_job_pilot_id === pilot.id && brief.credit_job_status !== "cancelled" ? brief : null;
  const balance = await creditBalance(supabase, pilot.id);
  const { data: rule } = await supabase
    .from("pilot_bid_rules")
    .select("*")
    .eq("pilot_id", pilot.id)
    .eq("service_slug", brief.service_slug)
    .maybeSingle();
  const myRule = rule as PilotBidRule | null;
  const suggested = market && isServiceSlug(brief.service_slug) ? getPriceRange(brief.service_slug, market.code) : null;
  const distanceKm =
    brief.latitude !== null && brief.longitude !== null
      ? Math.round(haversineKm({ latitude: brief.latitude, longitude: brief.longitude }, pilot))
      : null;
  // What the client decided from their dashboard (client accounts). Older rows have no status.
  const decision = (brief as JobBrief & { client_status?: string | null; hired_bid_id?: string | null });
  const clientStatus = decision.client_status ?? "open";
  const hiredMe = clientStatus === "hired" && Boolean(mine) && decision.hired_bid_id === mine?.id;
  const pricing = marketPricing(pilot.country_code);
  const launchDeadline = launchOfferDeadline(pilot);
  const ageMinutes = Math.max(0, Math.round((Date.now() - new Date(brief.created_at).getTime()) / 60000));
  const age =
    ageMinutes < 1 ? "just now" : ageMinutes < 60 ? `${ageMinutes} min ago` : ageMinutes < 1440 ? `${Math.round(ageMinutes / 60)} h ago` : `${Math.round(ageMinutes / 1440)} days ago`;

  return (
    <div className="container-page py-8 lg:py-14">
      <p className="eyebrow">New job · posted {age}</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
        {brief.custom_title || service?.shortName || "Drone job"} in {brief.job_location_query}
      </h1>
      <p className="mt-2 text-sm text-slate-400">
        For {pilot.business_name} · {distanceKm === null ? countryName(brief.country_code) : distanceKm < 1 ? "under 1 km from your base" : `about ${distanceKm} km from your base`}
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          <JobTicket
            reference={briefReference(brief.id)}
            fields={[
              { label: "Service", value: brief.custom_title || service?.shortName || "Custom drone job" },
              { label: "When", value: urgencyLabel(brief.urgency) },
              { label: "Site", value: `${brief.job_location_query}, ${countryName(brief.country_code)}` },
              { label: "Quotes in", value: `${bids.length} of ${MAX_QUOTES_PER_JOB}` },
            ]}
          />
          {brief.credit_job_kind === "free" && brief.credit_job_status === "open" && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm leading-relaxed text-emerald-100">
              <p className="font-semibold text-white">Free job · earn {brief.credit_job_credits ?? 0} credits</p>
              <p className="mt-1">
                Do this job at no charge to the client and we pay you {brief.credit_job_credits ?? 0} credits once
                it&apos;s done. Taking it costs nothing and shows you the client&apos;s details. The first pilot to
                take it gets it.
              </p>
              <TakeFreeJob code={params.code} credits={brief.credit_job_credits ?? 0} />
            </div>
          )}
          {freeJob && brief.credit_job_status !== "open" && !creditJob && (
            <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4 text-sm text-slate-300">
              Another pilot already took this free job.
            </div>
          )}
          {creditJob && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm leading-relaxed text-emerald-100">
              <p className="font-semibold text-white">
                {creditJob.credit_job_kind === "free"
                  ? "Your free job · paid to you in credits"
                  : creditJob.credit_job_kind === "redo"
                    ? "Free redo · paid to you in credits"
                    : "Job for credits"}
              </p>
              <p className="mt-1">
                {creditJob.credit_job_kind === "free"
                  ? `It's yours. Contact the client, do the job at no charge to them, and you get ${creditJob.credit_job_credits ?? 0} credits once we mark it done${creditJob.credit_job_status === "done" ? " (done, credits added)" : ""}.`
                  : creditJob.credit_job_kind === "redo"
                  ? `This is a free redo for a client we are making things right with. Do it to your usual standard at no charge to the client, and you get ${creditJob.credit_job_credits ?? 0} credits once it's done.`
                  : `The client pays us ${creditJob.credit_job_amount ? formatAmount(creditJob.credit_job_amount, brief.country_code) : "the agreed price"} for this job and you get ${creditJob.credit_job_credits ?? 0} credits${creditJob.credit_job_paid_at ? " (paid, credits added)" : " as soon as they pay"}. You still do the job as the service provider, so please don't invoice them.`}
              </p>
              {creditJob.credit_job_kind === "free" && (
                <p className="mt-3 text-white">
                  {brief.client_name} · <a className="underline" href={`mailto:${brief.client_email}`}>{brief.client_email}</a>
                  {brief.client_phone ? (
                    <>
                      {" · "}
                      <a className="underline" href={`tel:${brief.client_phone}`}>{brief.client_phone}</a>
                    </>
                  ) : null}
                </p>
              )}
            </div>
          )}
          {mine && !creditJob && market && !freeJob && isStripeConfigured() && (
            <CreditJobOffer
              code={params.code}
              stripeReady={isStripeConfigured()}
              currency={market.currency}
              defaultAmount={String(mine.price_from)}
              creditsPerUnit={(CREDIT_PACKS[0].credits / marketPricing(brief.country_code).packs[0]) * JOB_CREDIT_BONUS}
            />
          )}
          {brief.project_details && !mine && (
            <div className="card p-5">
              <p className="readout-label">What the client said</p>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-200">{brief.project_details}</p>
            </div>
          )}

          {clientStatus !== "open" && (
            <div
              className={`rounded-2xl border p-4 text-sm leading-relaxed ${
                hiredMe ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-100" : "border-slate-700 bg-slate-900 text-slate-300"
              }`}
            >
              <p className="font-semibold text-white">
                {hiredMe
                  ? "The client chose you for this job"
                  : clientStatus === "hired"
                    ? "The client has chosen a pilot"
                    : "The client has closed this job"}
              </p>
              <p className="mt-1">
                {hiredMe
                  ? "Get in touch today to confirm the date, the site details and the final price."
                  : "It no longer takes quotes, so nobody spends credits on it."}
              </p>
            </div>
          )}

          {!freeJob && (clientStatus === "open" || mine) && (
          <LeadQuote
            code={params.code}
            cost={cost}
            balance={balance}
            currency={market?.currency ?? ""}
            quotesIn={bids.length}
            maxQuotes={MAX_QUOTES_PER_JOB}
            paid={searchParams?.paid === "credits" || searchParams?.paid === "pro"}
            stripeReady={isStripeConfigured()}
            defaults={{
              priceFrom: myRule?.price_from ? String(myRule.price_from) : "",
              priceTo: myRule?.price_to ? String(myRule.price_to) : "",
              message: myRule?.message ?? "",
            }}
            guide={suggested ? { from: String(suggested.from), to: String(suggested.to) } : undefined}
            packs={CREDIT_PACKS.map((p, i) => ({
              id: p.id,
              credits: p.credits,
              price: formatAmount(pricing.packs[i], pilot.country_code),
            }))}
            unlocked={
              mine
                ? {
                    price: formatBidPrice(mine.price_from, mine.price_to, brief.country_code),
                    message: mine.message,
                    clientName: brief.client_name,
                    clientEmail: brief.client_email,
                    clientPhone: brief.client_phone,
                    details: brief.project_details,
                  }
                : null
            }
          />
          )}
        </div>

        <aside className="space-y-4">
          {launchDeadline && isStripeConfigured() && (
            <LaunchOffer
              code={params.code}
              deadline={launchDeadline}
              price={formatAmount(pricing.proMonthly, pilot.country_code)}
              months={LAUNCH_OFFER_MONTHS}
              creditsPerMonth={PRO_MONTHLY_CREDITS}
              stripeReady={isStripeConfigured()}
            />
          )}
          <JobAlertsPrompt code={params.code} />
          <div className="card p-5 text-sm leading-relaxed text-slate-400">
            <p className="readout-label">How quoting works</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4">
              <li>Seeing the job is free. Quoting costs {cost} credits.</li>
              <li>Your price reaches the client instantly, and you get their name, email and phone.</li>
              <li>Only {MAX_QUOTES_PER_JOB} pilots can quote on each job.</li>
              <li>
                Low-risk: if the client hasn&apos;t hired anyone {REFUND_AFTER_DAYS} days after your quote, half your
                credits come back automatically.
              </li>
              <li>Fake or spam job? We refund your credits.</li>
              <li>Win the job and get 4 or 5 stars from the client: earn {REVIEW_REWARD_CREDITS} free credits.</li>
              <li>0% commission. The client pays you directly.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
