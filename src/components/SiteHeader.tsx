import Link from "next/link";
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
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link href="/" aria-label={`${SITE.name} home`}>
          <Logo />
        </Link>
        <nav className="flex items-center gap-1 text-sm sm:gap-2" aria-label="Main">
          <Link
            href="/pilots"
            className="rounded-lg px-3 py-2 font-medium text-slate-300 hover:bg-slate-800/70 hover:text-white"
          >
            <span className="sm:hidden">Pilots</span>
            <span className="hidden sm:inline">Find Pilots</span>
          </Link>
          <Link
            href="/join"
            className="rounded-lg px-3 py-2 font-medium text-slate-300 hover:bg-slate-800/70 hover:text-white"
          >
            <span className="sm:hidden">Join</span>
            <span className="hidden sm:inline">For Pilots</span>
          </Link>
          <Link href="/#quote" className="btn-primary !px-4 !py-2">
            Get Quotes
          </Link>
        </nav>
      </div>
    </header>
  );
}
