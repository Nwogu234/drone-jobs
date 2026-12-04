import Link from "next/link";
import { CookieSettingsLink } from "@/components/CookieBanner";
import { ADS_ENABLED } from "@/lib/ad-tracking";
import { MARKET_LIST } from "@/config/markets";
import { CORE_SERVICE_LIST, SERVICE_LIST } from "@/config/services";
import { SITE } from "@/config/site";

export default function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="relative border-t border-slate-800 bg-slate-950">
      {/* A drone at the end of its flight line. */}
      <div className="container-page pointer-events-none relative hidden sm:block" aria-hidden="true">
        <div className="absolute inset-x-6 -top-px flex items-center lg:inset-x-8">
          <span className="h-px flex-1 border-t border-dashed border-brand-400/40" />
          <svg viewBox="-16 -13 32 26" className="-mt-px h-5 w-6 shrink-0 bg-slate-950 px-0.5">
            <path d="M-9 -6L9 6M9 -6L-9 6" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" />
            <g fill="rgba(34, 211, 238, 0.14)" stroke="#22d3ee" strokeWidth="1.5">
              <circle cx="-9" cy="-6" r="5" />
              <circle cx="9" cy="-6" r="5" />
              <circle cx="-9" cy="6" r="5" />
              <circle cx="9" cy="6" r="5" />
            </g>
            <rect x="-4.5" y="-4.5" width="9" height="9" rx="2.5" fill="#22d3ee" />
          </svg>
        </div>
      </div>
      <div className="container-page grid gap-8 py-8 sm:grid-cols-2 sm:gap-10 sm:py-12 lg:grid-cols-4">
        <div>
          <p className="text-lg font-bold text-white">{SITE.name}</p>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            The dispatch desk for commercial drone work. Licensed, insured local pilots. 0%
            commission. Clients pay pilots directly.
          </p>
          <p className="readout mt-4 flex items-center gap-2 text-[11px] text-slate-400">
            <span className="dj-blink h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
            Desk open · {MARKET_LIST.length} countries
          </p>
        </div>
        <div>
          <p className="readout-label !text-slate-300">Countries</p>
          <ul className="mt-2 grid grid-cols-2 gap-x-4 text-sm sm:mt-3 sm:block sm:space-y-2">
            {MARKET_LIST.map((market) => (
              <li key={market.code}>
                <Link href={`/${market.code}`} className="tap text-slate-400 hover:text-brand-300">
                  <span className="sm:hidden">{market.flag} </span>{market.name}<span className="hidden sm:inline"> drone pilots</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="readout-label !text-slate-300">Services</p>
          <ul className="mt-2 text-sm sm:mt-3 sm:space-y-2">
            {CORE_SERVICE_LIST.map((service) => (
              <li key={service.slug}>
                <Link
                  href={`/services/${service.slug}`}
                  className="tap text-slate-400 hover:text-brand-300"
                >
                  {service.shortName}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/services" className="tap text-slate-400 hover:text-brand-300">
                All {SERVICE_LIST.length} services
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="readout-label !text-slate-300">Dispatch desk</p>
          <ul className="mt-2 text-sm sm:mt-3 sm:space-y-2">
            <li>
              <Link href="/#quote" className="tap text-slate-400 hover:text-brand-300">
                Send a brief
              </Link>
            </li>
            <li>
              <Link href="/pilots" className="tap text-slate-400 hover:text-brand-300">
                Pilot roster
              </Link>
            </li>
            <li>
              <Link href="/join" className="tap text-slate-400 hover:text-brand-300">
                Claim a Founding Pilot spot
              </Link>
            </li>
            <li>
              <Link href="/join#pro" className="tap text-slate-400 hover:text-brand-300">
                Pro Verified / Priority Dispatch
              </Link>
            </li>
            <li>
              <Link href="/join" className="tap text-slate-400 hover:text-brand-300">
                Drone pilot jobs
              </Link>
            </li>
            <li>
              <Link href="/guides" className="tap text-slate-400 hover:text-brand-300">
                Guides
              </Link>
            </li>
            <li>
              <Link href="/dispute-lab" className="tap text-slate-400 hover:text-brand-300">
                Dispute Lab
              </Link>
            </li>
            <li>
              <Link href="/terms" className="tap text-slate-400 hover:text-brand-300">
                Terms
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="tap text-slate-400 hover:text-brand-300">
                Privacy and cookies
              </Link>
            </li>
            {ADS_ENABLED && (
              <li>
                <CookieSettingsLink className="tap text-left text-slate-400 hover:text-brand-300" />
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-800/80">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {SITE.legalName}. All rights reserved.
          </p>
          <p>
            Price guides are estimates. Always confirm a pilot&apos;s licence and insurance before
            a flight.
          </p>
        </div>
      </div>
    </footer>
  );
}
