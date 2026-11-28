"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QuoteWizard from "@/components/QuoteWizard";
import { DEFAULT_MARKET, MARKET_LIST, MARKETS, type MarketCode } from "@/config/markets";
import { SERVICE_LIST, formatPriceRange } from "@/config/services";
import { SITE } from "@/config/site";

const STORAGE_KEY = "dj-country";

function detectMarket(): MarketCode | null {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && saved in MARKETS) return saved as MarketCode;
  } catch {
    // Storage can be unavailable in private windows.
  }
  const locales = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const locale of locales) {
    const region = locale?.split("-")[1]?.toUpperCase();
    if (!region) continue;
    const match = MARKET_LIST.find((m) => m.localeRegions.includes(region));
    if (match) return match.code;
  }
  return null;
}

export default function HomeExperience() {
  const [country, setCountry] = useState<MarketCode>(DEFAULT_MARKET);
  const market = MARKETS[country];

  // Defaults to the UK, then switches to the visitor's market when we can tell.
  useEffect(() => {
    const detected = detectMarket();
    if (detected) setCountry(detected);
  }, []);

  function changeCountry(code: MarketCode) {
    setCountry(code);
    try {
      window.localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Ignore storage failures.
    }
  }

  return (
    <section className="relative overflow-hidden border-b border-slate-800">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(6,182,212,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(14,116,144,0.14),transparent_55%)]"
        aria-hidden="true"
      />
      <div className="container-page relative grid gap-10 py-12 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:py-20">
        <div>
          <p className="eyebrow">Commercial drone inspection &amp; aerial capture</p>
          <h1 className="mt-4 text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-5xl">
            Get 3 Quotes from Licensed, Insured Local Drone Pilots{" "}
            <span className="text-brand-400">in 30 Minutes</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            Post one brief. We match it to {market.regulatorShort} licensed pilots who cover your
            site in {market.nameInSentence}. They quote you directly, and you pay the pilot, not
            us.
          </p>

          <div className="mt-7">
            <p className="label" id="country-switcher-label">
              Your market
            </p>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-labelledby="country-switcher-label"
            >
              {MARKET_LIST.map((m) => {
                const selected = m.code === country;
                return (
                  <button
                    key={m.code}
                    type="button"
                    onClick={() => changeCountry(m.code)}
                    aria-pressed={selected}
                    title={m.name}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                      selected
                        ? "border-brand-400 bg-brand-500/15 text-white"
                        : "border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <span aria-hidden="true">{m.flag}</span>
                    <span className="uppercase">{m.code}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <dl className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Regulator
              </dt>
              <dd className="mt-1 text-sm font-semibold text-white">{market.regulator}</dd>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Insurance
              </dt>
              <dd className="mt-1 text-sm font-semibold text-white">{market.insurance}</dd>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Roof inspection from
              </dt>
              <dd className="mt-1 text-sm font-semibold text-white">
                {formatPriceRange("roof-inspection", country).split(" to ")[0]}
              </dd>
            </div>
          </dl>

          <div className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Popular in {market.name}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {market.cities.slice(0, 6).map((city) => (
                <Link
                  key={city.slug}
                  href={`/${market.code}/${city.slug}`}
                  className="rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-1 text-xs text-slate-300 hover:border-brand-500/60 hover:text-white"
                >
                  {city.name}
                </Link>
              ))}
              <Link
                href={`/${market.code}`}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-brand-300 hover:text-brand-200"
              >
                All {market.name} cities →
              </Link>
            </div>
          </div>

          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-400">
            <li>✓ Free for clients</li>
            <li>✓ 0% commission</li>
            <li>✓ {SERVICE_LIST.length} specialist services</li>
          </ul>
        </div>

        <div className="lg:pt-2">
          <QuoteWizard
            country={country}
            onCountryChange={changeCountry}
            heading={`Get 3 quotes in ${market.name}`}
          />
          <p className="mt-3 text-center text-xs text-slate-500">
            {SITE.name} is a directory. Pilots are independent operators who quote and invoice you
            directly.
          </p>
        </div>
      </div>
    </section>
  );
}
