import {
  EARNED_CREDIT_EXPIRY_DAYS,
  REFERRAL_CREDITS,
  REFERRAL_WELCOME_BONUS,
  REFUND_AFTER_DAYS,
  REFUND_SHARE,
  REFUNDS_PER_30_DAYS,
  REVIEW_REWARD_CREDITS,
} from "@/config/credits";

const half = REFUND_SHARE === 0.5 ? "half" : `${Math.round(REFUND_SHARE * 100)}%`;

/** The rules of low-risk quoting, in plain words. Shared by /join, job pages and the pilot desk. */
export function riskFreePoints(): { title: string; body: string }[] {
  return [
    {
      title: "Nobody hired? Credits back",
      body: `If the client hasn't hired anyone ${REFUND_AFTER_DAYS} days after your quote, ${half} your quote's credits come back automatically. No forms, no claims.`,
    },
    {
      title: "Good work earns credits",
      body: `When the client who chose you gives you 4 or 5 stars, you earn ${REVIEW_REWARD_CREDITS} free credits.`,
    },
    {
      title: "Invite pilots, earn credits",
      body: `When a pilot you invite joins and makes their first top-up, you get ${REFERRAL_CREDITS} credits and they get ${REFERRAL_WELCOME_BONUS} extra.`,
    },
  ];
}

export default function RiskFreePromise({ compact = false }: { compact?: boolean }) {
  return (
    <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5" aria-labelledby="risk-free-title">
      <p className="eyebrow !text-emerald-300">Low-risk quoting</p>
      <h2 id="risk-free-title" className="mt-2 text-lg font-bold text-white">
        Quote with confidence
      </h2>
      <ul className="mt-3 space-y-3 text-sm text-slate-300">
        {riskFreePoints().map((point) => (
          <li key={point.title} className="flex gap-2">
            <span className="mt-0.5 text-emerald-300" aria-hidden="true">
              ✓
            </span>
            <span>
              <span className="font-semibold text-white">{point.title}.</span> {point.body}
            </span>
          </li>
        ))}
      </ul>
      {!compact && (
        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          If the client picks another pilot, the quote stays spent: you had a fair shot at a real job. Credits given back or
          earned last {EARNED_CREDIT_EXPIRY_DAYS} days and are used first; up to {REFUNDS_PER_30_DAYS} refunds a month.
          Details in the{" "}
          <a href="/terms#credits" className="underline">
            Terms
          </a>
          .
        </p>
      )}
    </section>
  );
}
