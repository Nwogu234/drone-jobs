import { getMarket, type MarketCode } from "./markets";
import type { ServiceSlug } from "./services";

/**
 * Pilot credits. Clients post jobs free. Pilots see a job's service, area and
 * timing free; sending a quote (which also shows them the client's contact
 * details) costs credits. Change prices here.
 */

/** Credits a quote costs, by service. Bigger jobs cost more to quote on. */
export const QUOTE_COST: Record<ServiceSlug, number> = {
  "aerial-photography": 4,
  "roof-inspection": 6,
  "thermal-solar": 6,
  "construction-progress": 10,
  "lidar-topographic": 10,
  "wedding-event-filming": 4,
  "gutter-chimney-inspection": 4,
  "tree-survey": 4,
  "facade-inspection": 6,
  "insurance-claims-survey": 6,
  "agricultural-survey": 6,
  "3d-modelling": 6,
  "film-tv-production": 10,
  "wind-turbine-inspection": 10,
  "telecom-mast-inspection": 10,
  "power-line-inspection": 10,
  "bridge-inspection": 10,
  "confined-space-inspection": 10,
  "stockpile-volume-survey": 10,
  "crop-spraying": 10,
};

/** Custom jobs ("custom" slug) and anything unlisted cost the middle tier. */
export function quoteCost(slug: string): number {
  return QUOTE_COST[slug as ServiceSlug] ?? 6;
}

/** Most quotes a single job can receive, so every quote has a fair chance. */
export const MAX_QUOTES_PER_JOB = 5;

/** Free credits for a new pilot. Founding Pilots are the first spots in each country. */
export const WELCOME_CREDITS = 10;
export const FOUNDING_WELCOME_CREDITS = 30;

/** Credits included with each month of Pro Verified. */
export const PRO_MONTHLY_CREDITS = 30;

export interface CreditPack {
  id: "starter" | "standard" | "bulk";
  credits: number;
}

export const CREDIT_PACKS: CreditPack[] = [
  { id: "starter", credits: 20 },
  { id: "standard", credits: 50 },
  { id: "bulk", credits: 120 },
];

export interface MarketPricing {
  /** ISO 4217 code Stripe charges in. */
  currency: string;
  /** Price of each pack, in whole currency units, in CREDIT_PACKS order. */
  packs: [number, number, number];
  /** Pro Verified per month, whole currency units. */
  proMonthly: number;
}

/**
 * Local prices. The UK is the base (20 for £20, 50 for £45, 120 for £100,
 * Pro £29/month); the others are set to feel similar locally, not converted
 * at the exchange rate.
 */
export const MARKET_PRICING: Record<MarketCode, MarketPricing> = {
  uk: { currency: "gbp", packs: [20, 45, 100], proMonthly: 29 },
  ie: { currency: "eur", packs: [24, 54, 119], proMonthly: 35 },
  de: { currency: "eur", packs: [24, 54, 119], proMonthly: 35 },
  ca: { currency: "cad", packs: [35, 79, 175], proMonthly: 49 },
  au: { currency: "aud", packs: [39, 89, 195], proMonthly: 55 },
  ae: { currency: "aed", packs: [95, 215, 475], proMonthly: 135 },
  za: { currency: "zar", packs: [399, 899, 1999], proMonthly: 549 },
  ng: { currency: "ngn", packs: [15000, 33000, 72000], proMonthly: 22000 },
  us: { currency: "usd", packs: [25, 55, 119], proMonthly: 35 },
};

export function marketPricing(marketCode: string): MarketPricing {
  const market = getMarket(marketCode);
  return market ? MARKET_PRICING[market.code] : MARKET_PRICING.uk;
}

/** Rounds a price to whole pence/cents, so an agreed £149.99 stays £149.99 (F34). */
export function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/**
 * Reads a price someone typed ("£1,250.50", "149.99"). Returns null if it is
 * not a positive amount with at most two decimals.
 */
export function parseMoney(input: unknown): number | null {
  const text = String(input ?? "").replace(/[^\d.]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? roundMoney(value) : null;
}

export function formatAmount(amount: number, marketCode: string): string {
  const market = getMarket(marketCode);
  const whole = Number.isInteger(amount);
  return `${market?.currency ?? "£"}${amount.toLocaleString("en-GB", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function packPrice(packId: string, marketCode: string): { pack: CreditPack; amount: number } | null {
  const index = CREDIT_PACKS.findIndex((p) => p.id === packId);
  if (index < 0) return null;
  return { pack: CREDIT_PACKS[index], amount: marketPricing(marketCode).packs[index] };
}

/**
 * Job for credits: a pilot turns a job they won into credits. The client pays
 * us for that job and the pilot gets credits at the starter pack rate plus
 * this bonus (25%), so it beats every pack. In the UK a £300 job gives 375 credits.
 */
export const JOB_CREDIT_BONUS = 1.25;

export function creditsForJobFee(amount: number, marketCode: string): number {
  const pricing = marketPricing(marketCode);
  const perUnit = CREDIT_PACKS[0].credits / pricing.packs[0];
  return Math.max(1, Math.round(amount * perUnit * JOB_CREDIT_BONUS));
}

/**
 * Credits earned from jobs expire this many months after they are added, so
 * pilots use them and come back for another job. Bought credits never expire.
 */
export const JOB_CREDIT_EXPIRY_MONTHS = 4;

/** Days before expiry that pilots get a reminder email (sent once for each). */
export const EXPIRY_REMINDER_DAYS = [14, 3];

export function jobCreditExpiry(from: Date = new Date()): string {
  return addMonths(from, JOB_CREDIT_EXPIRY_MONTHS).toISOString();
}

/**
 * Founders' launch deal: LAUNCH_OFFER_MONTHS of Pro Verified for the price of
 * one month, paid once, with PRO_MONTHLY_CREDITS each month. A pilot can take
 * it within LAUNCH_OFFER_DAYS of their first job alert. The deadline is fixed
 * per pilot and never resets (no fake countdowns).
 */
export const LAUNCH_OFFER_MONTHS = 4;
export const LAUNCH_OFFER_DAYS = 7;

export function launchOfferDeadline(pilot: {
  launch_offer_starts_at?: string | null;
  launch_offer_used_at?: string | null;
  is_pro?: boolean | null;
}): string | null {
  if (!pilot.launch_offer_starts_at || pilot.launch_offer_used_at || pilot.is_pro) return null;
  const deadline = Date.parse(pilot.launch_offer_starts_at) + LAUNCH_OFFER_DAYS * 24 * 60 * 60 * 1000;
  return deadline > Date.now() ? new Date(deadline).toISOString() : null;
}

/**
 * Adds calendar months, keeping to the last day of a shorter month: 31 January
 * plus one month is 28 (or 29) February, not 3 March (F33).
 */
export function addMonths(from: Date | string, months: number): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

// ---------------------------------------------------------------------------
// Low-risk quoting (supabase/risk-free-quoting-2026-12-04.sql)
// Takes the fear out of paying to quote without giving the product away:
//   - If the client closes the request without hiring anyone, or has not
//     chosen anyone within REFUND_AFTER_DAYS, each pilot who quoted gets
//     REFUND_SHARE of the quote's credits back. If the client chose a pilot,
//     nothing comes back: every pilot had a fair chance at a real job.
//   - Refunded and earned credits expire after EARNED_CREDIT_EXPIRY_DAYS and
//     are spent first, so they cannot be stockpiled instead of buying.
//   - At most REFUNDS_PER_30_DAYS refunds per pilot in 30 days.
//   - Credits only, never cash.
// ---------------------------------------------------------------------------

/** Days a client has to choose a pilot before quotes are part-refunded. */
export const REFUND_AFTER_DAYS = 14;
/** Share of a quote's credits that comes back (rounded up to a whole credit). */
export const REFUND_SHARE = 0.5;
/** Most automatic refunds a pilot can get in 30 days. */
export const REFUNDS_PER_30_DAYS = 5;
/** Refunded and earned (review, invite) credits expire this many days after they are added. */
export const EARNED_CREDIT_EXPIRY_DAYS = 30;
/** Days after a request is sent that the client is asked (once) whether they chose a pilot. */
export const DECISION_NUDGE_DAYS = 7;
/** Only quotes sent from this date are covered, so old quotes are not refunded all at once. */
export const RISK_FREE_FROM = "2026-12-04T00:00:00Z";

export function refundCredits(spent: number): number {
  return Math.max(1, Math.ceil(spent * REFUND_SHARE));
}

export function earnedCreditExpiry(from: Date = new Date()): string {
  return new Date(from.getTime() + EARNED_CREDIT_EXPIRY_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/** Credits a pilot earns when the client who chose them leaves a 4 or 5 star review. */
export const REVIEW_REWARD_CREDITS = 3;
export const REVIEW_REWARD_MIN_RATING = 4;
/** Most review rewards a pilot can earn in 30 days (stops fake-job farming). */
export const REVIEW_REWARDS_PER_30_DAYS = 3;
/** A client can rate their pilot this many hours after choosing them, at the earliest. */
export const REVIEW_OPENS_AFTER_HOURS = 24;
/** Days after choosing a pilot that the client is asked (once) to rate them. */
export const REVIEW_REQUEST_DAYS = 5;

/** Credits a pilot earns when a pilot they invited makes their first payment. */
export const REFERRAL_CREDITS = 10;
/** Extra credits the invited pilot gets with their first payment. */
export const REFERRAL_WELCOME_BONUS = 5;
/** Most referral rewards a pilot can earn in 30 days. */
export const REFERRAL_REWARDS_PER_30_DAYS = 5;
