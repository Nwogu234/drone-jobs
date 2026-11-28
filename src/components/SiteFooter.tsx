import Link from "next/link";
import { MARKET_LIST } from "@/config/markets";
import { SERVICE_LIST } from "@/config/services";
import { SITE } from "@/config/site";

export default function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-slate-800 bg-slate-950">
      <div className="container-page grid gap-8 py-8 sm:grid-cols-2 sm:gap-10 sm:py-12 lg:grid-cols-4">
        <div>
          <p className="text-lg font-bold text-white">{SITE.name}</p>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            The commercial drone inspection and aerial capture directory. Licensed, insured local
            pilots. 0% commission. Clients pay pilots directly.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Countries</p>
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
          <p className="text-sm font-semibold text-white">Services</p>
          <ul className="mt-2 text-sm sm:mt-3 sm:space-y-2">
            {SERVICE_LIST.map((service) => (
              <li key={service.slug}>
                <Link
                  href={`/uk/london/${service.slug}`}
                  className="tap text-slate-400 hover:text-brand-300"
                >
                  {service.shortName}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Directory</p>
          <ul className="mt-2 text-sm sm:mt-3 sm:space-y-2">
            <li>
              <Link href="/#quote" className="tap text-slate-400 hover:text-brand-300">
                Get 3 quotes
              </Link>
            </li>
            <li>
              <Link href="/pilots" className="tap text-slate-400 hover:text-brand-300">
                Browse pilots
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
