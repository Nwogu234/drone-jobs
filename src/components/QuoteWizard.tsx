"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { OTHER_COUNTRIES, getOtherCountry } from "@/config/countries";
import { MARKET_LIST, MARKETS, type MarketCode } from "@/config/markets";
import {
  SERVICE_LIST,
  SERVICES,
  URGENCY_OPTIONS,
  formatPriceRange,
  type ServiceSlug,
  type UrgencyValue,
} from "@/config/services";

interface QuoteWizardProps {
  /** Pre-selected market. On the home page this follows the country switcher. */
  country?: MarketCode;
  onCountryChange?: (code: MarketCode) => void;
  initialService?: ServiceSlug;
  /** Pre-filled city or postcode. */
  initialLocation?: string;
  /** Step to open on. Defaults to the first step that is not pre-selected. */
  initialStep?: 1 | 2 | 3 | 4;
  heading?: string;
  id?: string;
}

interface SubmitResult {
  matched: number;
  usedFallback: boolean;
  handMatch: boolean;
}

const STEPS = ["Country", "Service", "Location", "Contact"] as const;

export default function QuoteWizard({
  country,
  onCountryChange,
  initialService,
  initialLocation,
  initialStep,
  heading = "Get 3 quotes in 30 minutes",
  id = "quote",
}: QuoteWizardProps) {
  const defaultStep: 1 | 2 | 3 | 4 =
    initialStep ?? (country && initialService ? 3 : country && !onCountryChange ? 2 : 1);

  const [step, setStep] = useState<number>(defaultStep);
  const [internalCountry, setInternalCountry] = useState<MarketCode>(country ?? "uk");
  // A country outside the launch markets: the brief is saved for hand-matching.
  const [isOther, setIsOther] = useState(false);
  const [otherCode, setOtherCode] = useState("");
  const [service, setService] = useState<ServiceSlug | "">(initialService ?? "");
  const [location, setLocation] = useState(initialLocation ?? "");
  const [urgency, setUrgency] = useState<UrgencyValue>("this-week");
  const [details, setDetails] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);

  // Follow the parent country switcher when it changes.
  useEffect(() => {
    if (country) {
      setInternalCountry(country);
      setIsOther(false);
    }
  }, [country]);

  const marketCode = internalCountry;
  const market = MARKETS[marketCode];
  const otherCountry = isOther ? getOtherCountry(otherCode) : undefined;
  const countryLabel = isOther ? (otherCountry?.name ?? "your country") : market.name;
  const countryInSentence = isOther ? countryLabel : market.nameInSentence;
  const selectedService = service ? SERVICES[service] : undefined;
  const estimate = useMemo(
    () => (service && !isOther ? formatPriceRange(service, marketCode) : null),
    [service, marketCode, isOther],
  );

  function chooseCountry(code: MarketCode) {
    setIsOther(false);
    setInternalCountry(code);
    onCountryChange?.(code);
    setError(null);
  }

  function goNext() {
    setError(null);
    if (step === 1 && isOther && !otherCountry) {
      setError("Choose your country from the list.");
      return;
    }
    if (step === 2 && !service) {
      setError("Choose the service you need to see a price estimate.");
      return;
    }
    if (step === 3 && location.trim().length < 2) {
      setError("Enter the city or postcode of the job site.");
      return;
    }
    setStep((s) => Math.min(4, s + 1));
  }

  function goBack() {
    setError(null);
    setStep((s) => Math.max(1, s - 1));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 4) {
      goNext();
      return;
    }
    if (isOther && !otherCountry) {
      setStep(1);
      setError("Choose your country from the list.");
      return;
    }
    if (!service) {
      setStep(2);
      setError("Choose the service you need.");
      return;
    }
    if (name.trim().length < 2) {
      setError("Enter your name so pilots know who to quote.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Enter a valid email address so pilots can send your quotes.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/briefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country_code: otherCountry ? otherCountry.code : marketCode,
          service_slug: service,
          job_location_query: location,
          urgency,
          project_details: details,
          client_name: name,
          client_email: email,
          client_phone: phone,
          website,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string; field?: string; matched?: number; usedFallback?: boolean; handMatch?: boolean }
        | null;
      if (!response.ok || !data?.ok) {
        if (data?.field === "location") setStep(3);
        setError(data?.error ?? "Something went wrong. Please try again.");
        return;
      }
      setResult({
        matched: data.matched ?? 0,
        usedFallback: Boolean(data.usedFallback),
        handMatch: Boolean(data.handMatch),
      });
    } catch {
      setError("We could not reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <div id={id} className="card scroll-mt-24 p-6 sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-2xl text-emerald-300">
          ✓
        </div>
        <h2 className="mt-4 text-2xl font-bold text-white">Your brief is on its way</h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          {result.handMatch ? (
            <>
              {countryLabel} is outside the countries where we match automatically, so we are
              checking our network for a licensed, insured pilot who is based near {location} or
              can travel there. We will email you with what we find.
            </>
          ) : result.matched > 0 ? (
            <>
              We sent your {selectedService?.shortName.toLowerCase()} brief to{" "}
              <strong className="text-white">
                {result.matched} licensed pilot{result.matched === 1 ? "" : "s"}
              </strong>{" "}
              {result.usedFallback ? "nearest to" : "covering"} {location}. They will contact you
              directly with quotes.
            </>
          ) : (
            <>
              We have your brief and are hand-picking {market.regulatorShort} licensed pilots who
              can cover {location}. We will introduce them to you by email.
            </>
          )}
        </p>
        <p className="mt-3 text-sm text-slate-400">
          A confirmation is on its way to <span className="text-slate-200">{email}</span>. The
          service is free for clients, and you pay your chosen pilot directly.
        </p>
        <button
          type="button"
          className="btn-secondary mt-6"
          onClick={() => {
            setResult(null);
            setStep(2);
            setDetails("");
          }}
        >
          Post another brief
        </button>
      </div>
    );
  }

  return (
    <form id={id} onSubmit={handleSubmit} className="card scroll-mt-24 p-5 sm:p-7" noValidate>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white sm:text-2xl">
            {isOther ? `Request a quote in ${countryLabel}` : heading}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Free for clients. No obligation.{" "}
            {isOther ? "Licensed" : `${market.regulatorShort} licensed`}, insured pilots.
          </p>
        </div>
        <span className="badge shrink-0 border-slate-700 bg-slate-800 text-slate-300">
          Step {step} of 4
        </span>
      </div>

      <ol className="mt-5 grid grid-cols-4 gap-2" aria-label="Progress">
        {STEPS.map((label, index) => {
          const number = index + 1;
          const done = number < step;
          const active = number === step;
          return (
            <li key={label} aria-current={active ? "step" : undefined}>
              <span
                className={`block h-1.5 rounded-full ${
                  done || active ? "bg-brand-400" : "bg-slate-800"
                }`}
              />
              <span
                className={`mt-1.5 hidden text-[11px] font-medium uppercase tracking-wide sm:block ${
                  active ? "text-brand-300" : done ? "text-slate-300" : "text-slate-600"
                }`}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-5 sm:mt-6 sm:min-h-[17rem]">
        {step === 1 && (
          <fieldset>
            <legend className="label">Where is the job?</legend>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {MARKET_LIST.map((m) => {
                const selected = !isOther && m.code === marketCode;
                return (
                  <button
                    key={m.code}
                    type="button"
                    onClick={() => chooseCountry(m.code)}
                    aria-pressed={selected}
                    className={`flex min-h-[52px] items-center gap-2 rounded-xl border px-3 py-2 text-left transition sm:block sm:py-3 ${
                      selected
                        ? "border-brand-400 bg-brand-500/10 text-white"
                        : "border-slate-700 bg-slate-950/40 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <span className="block text-xl">{m.flag}</span>
                    <span className="block text-sm font-semibold leading-tight sm:mt-1">{m.name}</span>
                    <span className="mt-0.5 hidden text-[11px] text-slate-400 sm:block">
                      {m.regulatorShort} licensed
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                setIsOther(true);
                setError(null);
              }}
              aria-pressed={isOther}
              className={`mt-2.5 flex min-h-[52px] w-full items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                isOther
                  ? "border-brand-400 bg-brand-500/10 text-white"
                  : "border-slate-700 bg-slate-950/40 text-slate-300 hover:border-slate-500"
              }`}
            >
              <span className="text-xl" aria-hidden="true">
                🌍
              </span>
              <span className="text-sm font-semibold leading-tight">
                Another country
                <span className="block text-xs font-normal text-slate-400">
                  We will check our network for you
                </span>
              </span>
            </button>
            {isOther ? (
              <div className="mt-3">
                <label htmlFor={`${id}-other-country`} className="label">
                  Your country
                </label>
                <select
                  id={`${id}-other-country`}
                  className="input"
                  value={otherCode}
                  onChange={(e) => {
                    setOtherCode(e.target.value);
                    setError(null);
                  }}
                >
                  <option value="">Choose your country</option>
                  {OTHER_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <p className="mt-3 text-xs text-slate-500">
                  We do not match automatically here yet. Send your brief and we will look for a
                  licensed, insured pilot who is nearby or can travel to you.
                </p>
              </div>
            ) : (
              <p className="mt-4 text-xs text-slate-500">
                Pilots in {market.nameInSentence} are checked for {market.regulator} credentials
                and {market.insurance}.
              </p>
            )}
          </fieldset>
        )}

        {step === 2 && (
          <fieldset>
            <legend className="label">
              What do you need in {countryInSentence}?
            </legend>
            <div className="space-y-2">
              {SERVICE_LIST.map((s) => {
                const selected = s.slug === service;
                return (
                  <button
                    key={s.slug}
                    type="button"
                    onClick={() => {
                      setService(s.slug);
                      setError(null);
                    }}
                    aria-pressed={selected}
                    className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                      selected
                        ? "border-brand-400 bg-brand-500/10"
                        : "border-slate-700 bg-slate-950/40 hover:border-slate-500"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span className="text-lg" aria-hidden="true">
                        {s.icon}
                      </span>
                      <span className="text-sm font-medium text-slate-100">{s.name}</span>
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">
                      {isOther
                        ? "Quote on request"
                        : `from ${formatPriceRange(s.slug, marketCode).split(" to ")[0]}`}
                    </span>
                  </button>
                );
              })}
            </div>
            {selectedService && estimate && (
              <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">
                  Instant estimate for {market.name}
                </p>
                <p className="mt-1 text-2xl font-bold text-white">{estimate}</p>
                <p className="mt-1 text-xs text-slate-300">
                  Typical price for a single-site {selectedService.shortName.toLowerCase()}.{" "}
                  {selectedService.typicalTurnaround}. Your quotes will be exact.
                </p>
              </div>
            )}
          </fieldset>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <label htmlFor={`${id}-location`} className="label">
                City or {isOther ? "postal code" : market.postalCodeLabel.toLowerCase()} of the job
                site
              </label>
              <input
                id={`${id}-location`}
                className="input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={
                  isOther
                    ? "e.g. your city or postal code"
                    : `e.g. ${market.cities[0].name} or ${market.postalCodePlaceholder.replace(/^e\.g\.\s*/, "")}`
                }
                autoComplete="postal-code"
                maxLength={160}
              />
            </div>
            <fieldset>
              <legend className="label">How soon do you need it?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {URGENCY_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={`flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                      urgency === option.value
                        ? "border-brand-400 bg-brand-500/10 text-white"
                        : "border-slate-700 bg-slate-950/40 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`${id}-urgency`}
                      value={option.value}
                      checked={urgency === option.value}
                      onChange={() => setUrgency(option.value)}
                      className="h-4 w-4 accent-cyan-400"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor={`${id}-details`} className="label">
                Project details <span className="text-slate-500">(optional)</span>
              </label>
              <textarea
                id={`${id}-details`}
                className="input min-h-[5rem]"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Site size, building height, access, the outputs you need..."
                maxLength={2000}
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3.5 text-sm text-slate-300">
              <span className="font-semibold text-white">{selectedService?.shortName}</span> in{" "}
              <span className="font-semibold text-white">{location}</span>, {countryLabel}
              {estimate && <span className="text-slate-400"> · est. {estimate}</span>}
            </div>
            <div>
              <label htmlFor={`${id}-name`} className="label">
                Your name
              </label>
              <input
                id={`${id}-name`}
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                required
                maxLength={120}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={`${id}-email`} className="label">
                  Work email
                </label>
                <input
                  id={`${id}-email`}
                  type="email"
                  inputMode="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                  maxLength={254}
                />
              </div>
              <div>
                <label htmlFor={`${id}-phone`} className="label">
                  Phone <span className="text-slate-500">(optional)</span>
                </label>
                <input
                  id={`${id}-phone`}
                  type="tel"
                  inputMode="tel"
                  className="input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={isOther ? "Include your country code" : market.phonePlaceholder}
                  autoComplete="tel"
                  maxLength={40}
                />
              </div>
            </div>
            {/* Honeypot field, hidden from real visitors. */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor={`${id}-website`}>Website</label>
              <input
                id={`${id}-website`}
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              We share these details only with the pilots matched to your brief so they can quote
              you.
            </p>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      <div className="mt-6 flex items-center justify-between gap-3 [&>.btn-primary]:flex-1 sm:[&>.btn-primary]:flex-none">
        {step > 1 ? (
          <button type="button" onClick={goBack} className="btn-secondary" disabled={submitting}>
            Back
          </button>
        ) : (
          <span className="hidden sm:block" />
        )}
        {step < 4 ? (
          <button key="next" type="button" onClick={goNext} className="btn-primary">
            Continue
          </button>
        ) : (
          <button key="submit" type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? "Matching pilots..." : "Get my 3 quotes"}
          </button>
        )}
      </div>
    </form>
  );
}
