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
  // Set when the visitor picks a country outside the launch markets.
  const [otherName, setOtherName] = useState<string | null>(null);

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
      <div className="container-page relative grid gap-6 pb-8 pt-6 lg:grid-cols-[1.05fr_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-0 lg:py-20">
        {/* First screen on a phone: headline, one line, one button. */}
        <div className="lg:col-start-1 lg:row-start-1">
          <p className="eyebrow hidden sm:block">Commercial drone inspection &amp; aerial capture</p>
          <h1 className="text-[2.125rem] font-extrabold leading-[1.1] tracking-tight text-white sm:mt-4 sm:text-5xl">
            {otherName ? (
              <>
                <span className="sm:hidden">
                  Quotes from
                  <br />
                  licensed, insured
                  <br />
                  drone pilots
                  <br />
                  <span className="text-brand-400">in {otherName}</span>
                </span>
                <span className="hidden sm:inline">
                  Get Quotes from Licensed, Insured Drone Pilots{" "}
                  <span className="text-brand-400">in {otherName}</span>
                </span>
              </>
            ) : (
              <>
                <span className="sm:hidden">
                  3 quotes from
                  <br />
                  licensed, insured
                  <br />
                  drone pilots
                  <br />
                  <span className="text-brand-400">in 30 minutes</span>
                </span>
                <span className="hidden sm:inline">
                  Get 3 Quotes from Licensed, Insured Local Drone Pilots{" "}
                  <span className="text-brand-400">in 30 Minutes</span>
                </span>
              </>
            )}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-300 sm:hidden">
            Local pilots quote you directly. You pay the pilot, not us.
          </p>
          <p className="mt-5 hidden max-w-xl text-lg leading-relaxed text-slate-300 sm:block">
            {otherName ? (
              <>
                Post one brief. We do not match automatically in {otherName} yet, so we check our
                network for a licensed, insured pilot who is nearby or can travel to your site.
                You pay the pilot, not us.
              </>
            ) : (
              <>
                Post one brief. We match it to {market.regulatorShort} licensed pilots who cover
                your site in {market.nameInSentence}. They quote you directly, and you pay the
                pilot, not us.
              </>
            )}
          </p>
          <a href="#quote" data-primary-cta className="btn-primary mt-5 w-full !min-h-[56px] lg:hidden">
            Get my 3 quotes
          </a>
        </div>

        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:pt-2">
          <QuoteWizard
            country={country}
            onCountryChange={changeCountry}
            onOtherCountryChange={setOtherName}
            heading={`Get 3 quotes in ${market.name}`}
          />
          <p className="mt-3 text-center text-xs text-slate-500">
            {SITE.name} is a directory. Pilots are independent operators who quote and invoice you
            directly.
          </p>
        </div>

        <div className="lg:col-start-1 lg:row-start-2">
          <dl className="grid gap-px overflow-hidden rounded-xl border border-slate-800 bg-slate-800 sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:border-0 sm:bg-transparent lg:mt-7">
            <div className="bg-slate-900 p-3.5 sm:rounded-xl sm:border sm:border-slate-800 sm:bg-slate-900/60">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {otherName ? "Pilots" : "Regulator"}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-white">
                {otherName ? "Licensed for commercial work" : market.regulator}
              </dd>
            </div>
            <div className="bg-slate-900 p-3.5 sm:rounded-xl sm:border sm:border-slate-800 sm:bg-slate-900/60">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Insurance
              </dt>
              <dd className="mt-1 text-sm font-semibold text-white">
                {otherName ? "Commercial liability cover" : market.insurance}
              </dd>
            </div>
            <div className="bg-slate-900 p-3.5 sm:rounded-xl sm:border sm:border-slate-800 sm:bg-slate-900/60">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {otherName ? `Pricing in ${otherName}` : "Roof inspection from"}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-white">
                {otherName
                  ? "Quote on request"
                  : formatPriceRange("roof-inspection", country).split(" to ")[0]}
              </dd>
            </div>
          </dl>

          <div className={otherName ? "hidden" : "mt-6"}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Popular in {market.name}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {market.cities.slice(0, 6).map((city) => (
                <Link
                  key={city.slug}
                  href={`/${market.code}/${city.slug}`}
                  className="flex min-h-[44px] items-center rounded-lg border border-slate-800 bg-slate-900/60 px-3 text-sm text-slate-300 hover:border-brand-500/60 hover:text-white sm:min-h-0 sm:px-2.5 sm:py-1 sm:text-xs"
                >
                  {city.name}
                </Link>
              ))}
              <Link
                href={`/${market.code}`}
                className="col-span-2 flex min-h-[44px] items-center text-sm font-medium text-brand-300 hover:text-brand-200 sm:min-h-0 sm:px-2.5 sm:py-1 sm:text-xs"
              >
                All {market.name} cities →
              </Link>
            </div>
          </div>

          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-400">
            <li>✓ Free for clients</li>
            <li>✓ 0% commission</li>
            <li>✓ {SERVICE_LIST.length} specialist services</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
