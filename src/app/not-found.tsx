import Link from "next/link";
import HeroBackdrop from "@/components/HeroBackdrop";
import { MARKET_LIST } from "@/config/markets";

export default function NotFound() {
  return (
    <div className="relative overflow-hidden">
      <HeroBackdrop />
      <div className="container-page relative py-16 text-center sm:py-20">
        {/* A scope with nothing on it. */}
        <svg viewBox="0 0 120 120" className="mx-auto h-28 w-28" aria-hidden="true">
          <g fill="none" stroke="rgba(34, 211, 238, 0.35)" strokeWidth="1">
            <circle cx="60" cy="60" r="54" />
            <circle cx="60" cy="60" r="36" strokeDasharray="2 4" />
            <circle cx="60" cy="60" r="18" strokeDasharray="2 4" />
            <path d="M60 2v116M2 60h116" stroke="rgba(34, 211, 238, 0.18)" />
          </g>
          <circle cx="60" cy="60" r="30" fill="none" stroke="#22d3ee" strokeWidth="1.5" className="dj-ping" />
          <circle cx="60" cy="60" r="3" fill="#22d3ee" />
        </svg>
        <p className="readout mt-6 text-sm font-semibold text-brand-300">No signal · 404</p>
        <h1 className="mt-3 text-3xl font-extrabold text-white sm:text-4xl">Out of range.</h1>
        <p className="mx-auto mt-3 max-w-lg text-slate-400">
          This page is not on the chart. Pick a country below, or head back to the desk to send a
          brief.
        </p>
        <ul className="mx-auto mt-8 flex max-w-2xl flex-wrap justify-center gap-2">
          {MARKET_LIST.map((market) => (
            <li key={market.code}>
              <Link
                href={`/${market.code}`}
                className="flex min-h-[44px] items-center rounded-lg border border-slate-800 bg-slate-900/60 px-3 text-sm text-slate-300 hover:border-brand-500/60 hover:text-white sm:min-h-0 sm:py-1.5"
              >
                {market.flag} {market.name}
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/" className="btn-primary mt-8">
          Back to the desk
        </Link>
      </div>
    </div>
  );
}
