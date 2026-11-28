import Link from "next/link";
import { MARKET_LIST } from "@/config/markets";
import { SERVICE_LIST } from "@/config/services";
import { SITE } from "@/config/site";

export default function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-slate-800 bg-slate-950">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-lg font-bold text-white">{SITE.name}</p>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            The commercial drone inspection and aerial capture directory. Licensed, insured local
            pilots. 0% commission. Clients pay pilots directly.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Countries</p>
          <ul className="mt-3 space-y-2 text-sm">
            {MARKET_LIST.map((market) => (
              <li key={market.code}>
                <Link href={`/${market.code}`} className="text-slate-400 hover:text-brand-300">
                  Drone pilots in {market.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Services</p>
          <ul className="mt-3 space-y-2 text-sm">
            {SERVICE_LIST.map((service) => (
              <li key={service.slug}>
                <Link
                  href={`/uk/london/${service.slug}`}
                  className="text-slate-400 hover:text-brand-300"
                >
                  {service.shortName}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Directory</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link href="/#quote" className="text-slate-400 hover:text-brand-300">
                Get 3 quotes
              </Link>
            </li>
            <li>
              <Link href="/pilots" className="text-slate-400 hover:text-brand-300">
                Browse pilots
              </Link>
            </li>
            <li>
              <Link href="/join" className="text-slate-400 hover:text-brand-300">
                Claim a Founding Pilot spot
              </Link>
            </li>
            <li>
              <Link href="/join#pro" className="text-slate-400 hover:text-brand-300">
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
