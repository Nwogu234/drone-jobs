"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import QuoteWizard from "@/components/QuoteWizard";
import { useHomeCountry } from "@/components/home/HomeCountry";
import { HOME_CLAIMS, HOME_PHOTOS } from "@/config/home";
import { MARKET_LIST, type MarketCode } from "@/config/markets";
import { CORE_SERVICE_LIST, MORE_SERVICE_LIST, type ServiceSlug } from "@/config/services";

/** Value of the "describe it yourself" choice in the hero's service list. */
const DESCRIBE = "describe";
/** Value of the "another country" choice: the form then offers every country. */
const OTHER_COUNTRY = "other";

interface Start {
  location: string;
  service?: ServiceSlug;
  describe: boolean;
  otherCountry: boolean;
}

/**
 * Screen one: the question, the answer and the first two answers of the brief.
 * Posting opens the full quote form in the same place, already filled in.
 */
export default function HomeHero() {
  const { country, setCountry, setOtherName } = useHomeCountry();
  const [where, setWhere] = useState("");
  const [what, setWhat] = useState("");
  const [otherCountry, setOtherCountry] = useState(false);
  const [start, setStart] = useState<Start | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  // Bring the opened form into view, so the next question is on screen.
  useEffect(() => {
    if (!start) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    formRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [start]);

  function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStart({
      location: otherCountry ? "" : where.trim(),
      service: what && what !== DESCRIBE ? (what as ServiceSlug) : undefined,
      describe: what === DESCRIBE,
      otherCountry,
    });
  }

  return (
    <section className="relative isolate overflow-hidden border-b border-slate-800">
      <Image
        src={HOME_PHOTOS.hero.src}
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-20 object-cover object-center"
      />
      {/* Dark wash so the words read on any part of the photo. */}
      <div
        className="absolute inset-0 -z-10 bg-gradient-to-b from-slate-950/70 via-slate-950/55 to-slate-950 lg:bg-gradient-to-r lg:from-slate-950/90 lg:via-slate-950/60 lg:to-slate-950/20"
        aria-hidden="true"
      />
      <div className="container-page grid gap-6 pb-10 pt-8 sm:pt-12 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-12 lg:py-24">
        <div>
          <h1 className="text-[2.25rem] font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
            Do you need a drone?
            <span className="mt-1 block text-brand-300">Need a view from the sky?</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-200 sm:mt-6 sm:text-lg">
            Licensed, insured pilots near you, for roofs, weddings, sites, land and filming. Post
            your brief free
            {HOME_CLAIMS.replyTime ? " and pilots often reply within about 30 minutes." : "."}
          </p>
        </div>

        <div ref={formRef} className="scroll-mt-4 sm:scroll-mt-24">
          {start ? (
            <QuoteWizard
              country={country}
              onCountryChange={setCountry}
              onOtherCountryChange={setOtherName}
              initialLocation={start.location || undefined}
              initialService={start.service}
              initialCustomText={start.describe ? "" : undefined}
              initialStep={start.location ? 2 : 1}
              heading="Post your brief free"
              showSubtitle={false}
            />
          ) : (
            <form
              id="quote"
              onSubmit={post}
              className="card scroll-mt-24 space-y-3 bg-slate-900/85 p-4 backdrop-blur sm:p-6"
            >
              <div>
                <label htmlFor="hero-where" className="sr-only">
                  Where is the job?
                </label>
                <input
                  id="hero-where"
                  className="input !min-h-[52px] !text-base"
                  placeholder="Where is the job?"
                  value={where}
                  onChange={(e) => setWhere(e.target.value)}
                  disabled={otherCountry}
                  autoComplete="off"
                  maxLength={160}
                />
                <div className="mt-1.5 flex items-center gap-2 text-sm text-slate-400">
                  <label htmlFor="hero-country">Country</label>
                  <select
                    id="hero-country"
                    className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-950/60 px-2 text-sm text-slate-200 focus:border-brand-400 focus:outline-none"
                    value={otherCountry ? OTHER_COUNTRY : country}
                    onChange={(e) => {
                      if (e.target.value === OTHER_COUNTRY) {
                        setOtherCountry(true);
                      } else {
                        setOtherCountry(false);
                        setCountry(e.target.value as MarketCode);
                      }
                    }}
                  >
                    {MARKET_LIST.map((m) => (
                      <option key={m.code} value={m.code}>
                        {m.flag} {m.name}
                      </option>
                    ))}
                    <option value={OTHER_COUNTRY}>Another country</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="hero-what" className="sr-only">
                  What do you need?
                </label>
                <select
                  id="hero-what"
                  className={`input !min-h-[52px] !text-base ${what ? "" : "!text-slate-500"}`}
                  value={what}
                  onChange={(e) => setWhat(e.target.value)}
                >
                  <option value="">What do you need?</option>
                  {CORE_SERVICE_LIST.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.shortName}
                    </option>
                  ))}
                  <optgroup label="More">
                    {MORE_SERVICE_LIST.map((s) => (
                      <option key={s.slug} value={s.slug}>
                        {s.shortName}
                      </option>
                    ))}
                  </optgroup>
                  <option value={DESCRIBE}>Something else? Describe it</option>
                </select>
              </div>
              <button type="submit" className="btn-primary w-full !min-h-[56px] !text-base">
                Post your brief free
              </button>
              <p className="text-center text-sm text-slate-400">
                Free for clients. Pay your pilot directly. No commission on your job.
              </p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
