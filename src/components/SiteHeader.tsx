import Link from "next/link";
import MobileMenu from "@/components/MobileMenu";
import QuoteLink from "@/components/QuoteLink";
import { MARKET_LIST, totalCityCount } from "@/config/markets";
import { SITE } from "@/config/site";

function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden="true">
        <g fill="none" stroke="#22d3ee" strokeWidth="4" strokeLinecap="round">
          <circle cx="14" cy="14" r="9" />
          <circle cx="50" cy="14" r="9" />
          <circle cx="14" cy="50" r="9" />
          <circle cx="50" cy="50" r="9" />
          <path d="M21 21l22 22M43 21L21 43" />
        </g>
        <rect x="24" y="24" width="16" height="16" rx="4" fill="#22d3ee" />
      </svg>
      <span className="text-lg font-bold tracking-tight text-white">{SITE.name}</span>
    </span>
  );
}

export default function SiteHeader() {
  return (
    <header className="relative z-40 border-b border-slate-800/80 bg-slate-950 sm:sticky sm:top-0 sm:bg-slate-950/85 sm:backdrop-blur">
      {/* Desk status strip. Desktop only: phones keep the first screen for the headline. */}
      <div className="hidden border-b border-slate-800/60 bg-slate-950 lg:block">
        <div className="container-page flex h-7 items-center justify-between gap-4">
          <p className="readout flex items-center gap-2 text-[11px] text-slate-400">
            <span className="dj-blink h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
            Dispatch desk open · briefs accepted 24/7
          </p>
          <p className="readout text-[11px] text-slate-500">
            {MARKET_LIST.length} countries · {totalCityCount()} cities · 0% commission
          </p>
        </div>
      </div>
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link href="/" aria-label={`${SITE.name} home`} className="flex min-h-[44px] items-center">
          <Logo />
        </Link>
        <MobileMenu />
        <nav className="hidden items-center gap-2 text-sm sm:flex" aria-label="Main">
          <Link
            href="/pilots"
            className="rounded-lg px-3 py-2 font-medium text-slate-300 hover:bg-slate-800/70 hover:text-white"
          >
            Find Pilots
          </Link>
          <Link
            href="/join"
            className="rounded-lg px-3 py-2 font-medium text-slate-300 hover:bg-slate-800/70 hover:text-white"
          >
            For Pilots
          </Link>
          <Link
            href="/account"
            className="rounded-lg px-3 py-2 font-medium text-slate-300 hover:bg-slate-800/70 hover:text-white"
          >
            My Quotes
          </Link>
          <QuoteLink className="btn-primary !px-4 !py-2">Get Quotes</QuoteLink>
        </nav>
      </div>
    </header>
  );
}
