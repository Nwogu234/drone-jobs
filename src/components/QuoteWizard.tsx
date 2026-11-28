"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import DispatchResult from "@/components/DispatchResult";
import InstantBids from "@/components/InstantBids";
import type { PublicBid } from "@/lib/types";
import JobTicket from "@/components/JobTicket";
import ServiceArt from "@/components/ServiceArt";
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
  /** Called with the country name when one outside the launch markets is chosen, else null. */
  onOtherCountryChange?: (name: string | null) => void;
  /** Called with the ISO code of that country, else null. */
  onOtherCodeChange?: (code: string | null) => void;
  /** Called as the job site is typed, so the hero map can follow it. */
  onLocationChange?: (location: string) => void;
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
  /** Job reference shown on the ticket, e.g. DJ-1A2B3C4D. */
  reference: string;
  confirmationSent: boolean;
  /** Quotes pilots placed automatically the moment the brief was sent. */
  bids: PublicBid[];
}

/** Short timing labels for the job ticket. */
const WHEN_LABELS: Record<UrgencyValue, string> = {
  asap: "Within 48 hours",
  "this-week": "This week",
  "two-weeks": "Within 2 weeks",
  "this-month": "Within a month",
  flexible: "Flexible",
};

const STEPS = ["Country", "Service", "Location", "Contact"] as const;

export default function QuoteWizard({
  country,
  onCountryChange,
  onOtherCountryChange,
  onOtherCodeChange,
  onLocationChange,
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
  const resultRef = useRef<HTMLDivElement>(null);

  // Bring the dispatch log into view once the brief is sent.
  useEffect(() => {
    if (!result) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [result]);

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
  const otherName = otherCountry?.name ?? null;
  const otherIso = otherCountry?.code ?? null;
  useEffect(() => {
    onOtherCountryChange?.(otherName);
    onOtherCodeChange?.(otherIso);
  }, [otherName, otherIso, onOtherCountryChange, onOtherCodeChange]);
  useEffect(() => {
    onLocationChange?.(location);
  }, [location, onLocationChange]);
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
        | { ok?: boolean; error?: string; field?: string; matched?: number; usedFallback?: boolean; handMatch?: boolean; reference?: string; confirmationSent?: boolean; bids?: PublicBid[] }
        | null;
      if (!response.ok || !data?.ok) {
        if (data?.field === "location") setStep(3);
        setError(data?.error ?? "That did not go through. Try again.");
        return;
      }
      setResult({
        matched: data.matched ?? 0,
        usedFallback: Boolean(data.usedFallback),
        handMatch: Boolean(data.handMatch),
        reference: data.reference ?? "",
        confirmationSent: Boolean(data.confirmationSent),
        bids: Array.isArray(data.bids) ? data.bids : [],
      });
    } catch {
      setError("No connection to dispatch. Check your signal and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const ticketFields = [
    { label: "Service", value: selectedService?.shortName ?? "" },
    { label: "When", value: step >= 3 || result ? WHEN_LABELS[urgency] : "" },
    {
      label: "Site",
      value: location.trim() ? `${location.trim()}, ${countryLabel}` : isOther && !otherCountry ? "" : countryLabel,
    },
    { label: "Estimate", value: estimate ?? (isOther && service ? "Quote on request" : "") },
  ];

  if (result) {
    const site = location.trim();
    const pilotWord = `${result.matched} pilot${result.matched === 1 ? "" : "s"}`;
    const lines = result.handMatch
      ? [
          "Brief received.",
          `${countryLabel} is outside automatic matching. We are checking our network for a licensed, insured pilot near ${site} or able to travel there.`,
          "We will email you with what we find.",
        ]
      : result.bids.length > 0
        ? [
            "Brief sent.",
            `${pilotWord} notified near ${site}.`,
            `${result.bids.length} ${result.bids.length === 1 ? "pilot has" : "pilots have"} already quoted.`,
          ]
      : result.matched > 0 && !result.usedFallback
        ? [
            "Brief sent.",
            `${pilotWord} notified near ${site}.`,
            "First reply usually within 30 minutes in working hours. Pilots contact you directly.",
          ]
        : result.matched > 0
          ? [
              "Brief sent.",
              `No pilot covers ${site} yet, so the ${result.matched === 1 ? "nearest pilot was" : `${result.matched} nearest pilots were`} notified.`,
              "They contact you directly. Replies can take longer when a pilot has to travel.",
            ]
          : [
              "Brief received.",
              `No pilot is listed near ${site} yet. We are hand-picking ${market.regulatorShort} licensed pilots for you.`,
              "We will introduce them to you by email.",
            ];
    return (
      <div id={id} ref={resultRef} className="card scroll-mt-24 p-5 sm:p-7">
        <p className="readout-label !text-brand-300">Dispatch log</p>
        <div className="mt-4">
          <DispatchResult lines={lines} pilots={result.handMatch ? 0 : result.matched} />
        </div>
        {result.bids.length > 0 && <InstantBids bids={result.bids} delayMs={lines.length * 850} />}
        <JobTicket reference={result.reference || "Sent"} fields={ticketFields} className="mt-6" />
        <p className="mt-4 text-sm leading-relaxed text-slate-400">
          {result.confirmationSent ? (
            <>
              Confirmation sent to <span className="text-slate-200">{email}</span>.
            </>
          ) : (
            <>Keep your job reference. Quote it if you contact us about this brief.</>
          )}{" "}
          Free for clients. You pay your chosen pilot directly.
        </p>
        <button
          type="button"
          className="btn-secondary mt-5"
          onClick={() => {
            setResult(null);
            setStep(2);
            setDetails("");
          }}
        >
          Send another brief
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

      <div className={`mt-5 sm:mt-6 ${step === 1 ? "" : "sm:min-h-[17rem]"}`}>
        {step === 1 && (
          <fieldset>
            <legend className="label">Where is the job?</legend>
            <select
              id={`${id}-country`}
              aria-label="Country of the job"
              className="input"
              value={isOther ? otherCode : marketCode}
              onChange={(e) => {
                const value = e.target.value;
                if (value in MARKETS) {
                  chooseCountry(value as MarketCode);
                } else {
                  setIsOther(true);
                  setOtherCode(value);
                  setError(null);
                }
              }}
            >
              <optgroup label="Instant matching">
                {MARKET_LIST.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.flag} {m.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Other countries: we check our network">
                {OTHER_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            </select>
            {isOther ? (
              <div>
                <p className="mt-3 text-xs text-slate-500">
                  We do not match automatically here yet. Send your brief and we will look for a
                  licensed, insured pilot who is nearby or can travel to you.
                </p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">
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
                      <ServiceArt slug={s.slug} className="h-9 w-12 shrink-0 rounded-md" />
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
            {selectedService && (
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                {estimate ? "Typical single-site price. " : ""}
                {selectedService.typicalTurnaround}. Your quotes will be exact.
              </p>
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

      <JobTicket reference="Draft" fields={ticketFields} className="mt-5" />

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
            {submitting ? "Dispatching..." : "Send my brief"}
          </button>
        )}
      </div>
    </form>
  );
}
