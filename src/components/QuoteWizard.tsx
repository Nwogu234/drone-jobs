"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import DispatchResult from "@/components/DispatchResult";
import InstantBids from "@/components/InstantBids";
import type { PublicBid } from "@/lib/types";
import JobTicket from "@/components/JobTicket";
import ServiceArt from "@/components/ServiceArt";
import { HOME_CLAIMS } from "@/config/home";
import { OTHER_COUNTRIES, getOtherCountry } from "@/config/countries";
import { MARKET_LIST, MARKETS, type MarketCode } from "@/config/markets";
import {
  CORE_SERVICE_LIST,
  MORE_SERVICE_LIST,
  SERVICES,
  isCoreService,
  type Service,
  URGENCY_OPTIONS,
  formatPriceRange,
  type ServiceSlug,
  type UrgencyValue,
} from "@/config/services";

/** A job the client described themselves, written up for pilots. */
interface CustomDraft {
  /** The description this draft was written from. */
  from: string;
  title: string;
  /** The listed service this job plainly is, or "custom". */
  service: ServiceSlug | "custom";
  /** True when that service's price guide applies to the job. */
  fits: boolean;
  /** One thing pilots will want to know that is still missing. */
  question: string;
  /** False when the client's own words were used unchanged. */
  ai: boolean;
}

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
  /** Called with the checked job site once it is found on the map, else null. */
  onSiteChange?: (site: CheckedSite | null) => void;
  initialService?: ServiceSlug;
  /** Pre-filled city or postcode. */
  initialLocation?: string;
  /** Opens "Something else? Describe it", with any words the client has already written. */
  initialCustomText?: string;
  /** Step to open on. Defaults to the first step, where the job is. */
  initialStep?: 1 | 2 | 3 | 4;
  heading?: string;
  /** Show the "Free for clients" line under the heading. Off where the page has just said it. */
  showSubtitle?: boolean;
  id?: string;
}

/** A job site the location check has found. */
export interface CheckedSite {
  label: string;
  latitude: number;
  longitude: number;
}

/**
 * Result of checking the typed job site:
 *  - found: on the map, with its coordinates
 *  - missing: not found in a launch market, so the visitor must correct it
 *  - unplaced: not found in another country, which does not block the brief
 *  - unknown: the check itself could not run; the server checks again on send
 */
type SiteCheck =
  | { status: "found"; site: CheckedSite }
  | { status: "missing" | "unplaced"; message: string }
  | { status: "unknown" };

type SiteState = { key: string; checking: boolean; check: SiteCheck | null };

/** An address offered while typing. One without coordinates is a postcode still to complete. */
interface Suggestion {
  label: string;
  latitude?: number;
  longitude?: number;
}

function siteKeyFor(countryKey: string, text: string): string {
  const query = text.replace(/\s+/g, " ").trim();
  return countryKey && query.length >= 2 ? `${countryKey}|${query.toLowerCase()}` : "";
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

/** The four steps, in the order a client thinks about a job: where, when, what, then post it. */
const STEPS = ["Where", "When", "What", "Post"] as const;
const STEP_WHERE = 1;
const STEP_WHEN = 2;
const STEP_WHAT = 3;
const STEP_POST = 4;

export default function QuoteWizard({
  country,
  onCountryChange,
  onOtherCountryChange,
  onOtherCodeChange,
  onLocationChange,
  onSiteChange,
  initialService,
  initialLocation,
  initialCustomText,
  initialStep,
  heading = "Get up to 3 quotes",
  showSubtitle = true,
  id = "quote",
}: QuoteWizardProps) {
  const defaultStep: 1 | 2 | 3 | 4 = initialStep ?? STEP_WHERE;

  const [step, setStep] = useState<number>(defaultStep);
  // One id per job request: a double click or a retry after a timeout saves the job once (F07).
  const submissionId = useRef<string>(
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : "",
  );
  const [internalCountry, setInternalCountry] = useState<MarketCode>(country ?? "uk");
  // A country outside the launch markets: the brief is saved for hand-matching.
  const [isOther, setIsOther] = useState(false);
  const [otherCode, setOtherCode] = useState("");
  const [service, setService] = useState<ServiceSlug | "">(initialService ?? "");
  const [location, setLocation] = useState(initialLocation ?? "");
  const [urgency, setUrgency] = useState<UrgencyValue>("this-week");
  const [details, setDetails] = useState("");
  // "Something else": the client describes a job that is not on the list.
  const [customMode, setCustomMode] = useState(initialCustomText !== undefined);
  const [customText, setCustomText] = useState(initialCustomText?.trim() ?? "");
  const [customDraft, setCustomDraft] = useState<CustomDraft | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const locationRef = useRef<HTMLInputElement>(null);
  const [siteState, setSiteState] = useState<SiteState>({ key: "", checking: false, check: null });
  const siteCache = useRef(new Map<string, Promise<SiteCheck>>());
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  // Text that was just filled in from a suggestion, so it is not looked up again.
  const pickedText = useRef("");
  const [locating, setLocating] = useState(false);
  const [locateNote, setLocateNote] = useState<string | null>(null);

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
  // The job site is checked on the location step, not after the brief is sent.
  const countryKey = isOther ? (otherIso ?? "") : marketCode;
  const siteQuery = location.replace(/\s+/g, " ").trim();
  const siteKey = siteKeyFor(countryKey, location);
  const siteCheck = siteState.key === siteKey && siteKey ? siteState.check : null;
  const siteChecking = siteState.key === siteKey && siteKey ? siteState.checking : false;

  const checkSite = useCallback(
    async (key: string, code: string, query: string): Promise<SiteCheck> => {
      let pending = siteCache.current.get(key);
      if (!pending) {
        pending = fetch(`/api/geocode?country=${encodeURIComponent(code)}&q=${encodeURIComponent(query)}`)
          .then(async (response): Promise<SiteCheck> => {
            const data = (await response.json().catch(() => null)) as
              | { ok?: boolean; found?: boolean; blocking?: boolean; message?: string; label?: string; latitude?: number; longitude?: number }
              | null;
            if (!response.ok || !data?.ok) return { status: "unknown" };
            if (data.found && typeof data.latitude === "number" && typeof data.longitude === "number") {
              return {
                status: "found",
                site: { label: data.label || query, latitude: data.latitude, longitude: data.longitude },
              };
            }
            return {
              status: data.blocking ? "missing" : "unplaced",
              message: data.message ?? "We could not find that location.",
            };
          })
          .catch((): SiteCheck => ({ status: "unknown" }));
        siteCache.current.set(key, pending);
      }
      setSiteState((current) =>
        current.key === key && current.check ? current : { key, checking: true, check: null },
      );
      const check = await pending;
      // A check that could not run is not remembered, so the next try asks again.
      if (check.status === "unknown") siteCache.current.delete(key);
      setSiteState((current) => (current.key === key ? { key, checking: false, check } : current));
      return check;
    },
    [],
  );

  // Opened past the first step with a site already typed (the home page hero):
  // check it now, and go back to it if it cannot be found.
  const openedPastWhere = useRef(defaultStep > STEP_WHERE && siteKey !== "");
  useEffect(() => {
    if (!openedPastWhere.current) return;
    openedPastWhere.current = false;
    void checkSite(siteKey, countryKey, siteQuery).then((check) => {
      if (check.status === "missing") setStep(STEP_WHERE);
    });
  }, [checkSite, siteKey, countryKey, siteQuery]);

  // Suggest addresses as the visitor types.
  useEffect(() => {
    if (step !== STEP_WHERE || !countryKey || siteQuery.length < 3 || siteQuery === pickedText.current) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetch(`/api/places?country=${encodeURIComponent(countryKey)}&q=${encodeURIComponent(siteQuery)}`)
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { suggestions?: Suggestion[] } | null) => {
          if (cancelled) return;
          setSuggestions(Array.isArray(data?.suggestions) ? data.suggestions : []);
          setActiveSuggestion(-1);
        })
        .catch(() => {
          if (!cancelled) setSuggestions([]);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [step, countryKey, siteQuery]);

  /** Fill the field with a place that already has its coordinates. */
  function setKnownSite(label: string, latitude: number, longitude: number) {
    pickedText.current = label.replace(/\s+/g, " ").trim();
    setLocation(label);
    setSiteState({
      key: siteKeyFor(countryKey, label),
      checking: false,
      check: { status: "found", site: { label, latitude, longitude } },
    });
    setSuggestions([]);
    setSuggestOpen(false);
    setError(null);
  }

  function pickSuggestion(item: Suggestion) {
    setLocateNote(null);
    if (typeof item.latitude === "number" && typeof item.longitude === "number") {
      setKnownSite(item.label, item.latitude, item.longitude);
      return;
    }
    // A part-typed postcode: complete it and offer its streets next.
    setLocation(item.label);
    setSuggestOpen(true);
    locationRef.current?.focus();
  }

  function locateMe() {
    setLocateNote(null);
    setError(null);
    if (!("geolocation" in navigator)) {
      setLocateNote("This browser cannot share a location. Type the address instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        fetch(`/api/places?country=${encodeURIComponent(countryKey)}&lat=${latitude}&lon=${longitude}`)
          .then((response) => (response.ok ? response.json() : null))
          .then(
            (data: { found?: boolean; message?: string; suggestion?: Suggestion } | null) => {
              const place = data?.suggestion;
              if (data?.found && place && typeof place.latitude === "number" && typeof place.longitude === "number") {
                setKnownSite(place.label, place.latitude, place.longitude);
              } else {
                setLocateNote(data?.message ?? "We could not get your address. Type it instead.");
              }
            },
          )
          .catch(() => setLocateNote("We could not get your address. Type it instead."))
          .finally(() => setLocating(false));
      },
      (failure) => {
        setLocating(false);
        setLocateNote(
          failure.code === failure.PERMISSION_DENIED
            ? "Location sharing is switched off for this site. Type the address instead."
            : "We could not get your location. Type the address instead.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  const foundSite = siteCheck?.status === "found" ? siteCheck.site : null;
  useEffect(() => {
    onSiteChange?.(foundSite);
  }, [foundSite, onSiteChange]);

  const showSuggestions = step === STEP_WHERE && suggestOpen && suggestions.length > 0;

  const countryLabel = isOther ? (otherCountry?.name ?? "your country") : market.name;
  const countryInSentence = isOther ? countryLabel : market.nameInSentence;
  const selectedService = !customMode && service ? SERVICES[service] : undefined;
  // The listed service a described job turned out to be, if any.
  const customService =
    customMode && customDraft && customDraft.service !== "custom" ? SERVICES[customDraft.service] : undefined;

  // One button per service on the "what do you need" step.
  function renderServiceOption(s: Service) {
    const selected = !customMode && s.slug === service;
    return (
      <button
        key={s.slug}
        type="button"
        onClick={() => {
          setService(s.slug);
          setCustomMode(false);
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
          <span className="text-sm font-medium text-slate-100">{s.shortName}</span>
        </span>
        <span className="shrink-0 text-xs text-slate-400">
          {isOther
            ? "Quote on request"
            : `from ${formatPriceRange(s.slug, marketCode).split(" to ")[0]}`}
        </span>
      </button>
    );
  }
  const showMoreServices = Boolean(!customMode && service && !isCoreService(service));
  // A custom job only shows a price guide when a listed service plainly covers it.
  const pricedService: ServiceSlug | "" = customMode
    ? customDraft?.fits && customDraft.service !== "custom"
      ? customDraft.service
      : ""
    : service;
  const estimate = useMemo(
    () => (pricedService && !isOther ? formatPriceRange(pricedService, marketCode) : null),
    [pricedService, marketCode, isOther],
  );

  /** Uses the client's words exactly as typed. Also the fallback when the AI cannot help. */
  function keepOwnWords(text: string) {
    const firstLine = text.split(/[\n.!?]/)[0]?.trim() ?? "";
    setCustomDraft({
      from: text,
      title: (firstLine.length > 60 ? `${firstLine.slice(0, 57).trimEnd()}...` : firstLine) || "Custom drone job",
      service: "custom",
      fits: false,
      question: "",
      ai: false,
    });
    setDetails(text);
  }

  /** Has the AI write the client's description up as a brief pilots can quote from. */
  async function writeCustomBrief(text: string) {
    setDrafting(true);
    try {
      const response = await fetch("/api/brief-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: text, country: otherCountry ? otherCountry.code : marketCode }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; title?: string; brief?: string; service?: string; fits?: boolean; question?: string; ai?: boolean }
        | null;
      if (!response.ok || !data?.ok || !data.title || !data.brief) {
        keepOwnWords(text);
        return;
      }
      setCustomDraft({
        from: text,
        title: data.title,
        service: data.service && data.service in SERVICES ? (data.service as ServiceSlug) : "custom",
        fits: Boolean(data.fits),
        question: data.question ?? "",
        ai: Boolean(data.ai),
      });
      setDetails(data.brief);
    } catch {
      // Never a dead end: the brief goes out in the client's own words.
      keepOwnWords(text);
    } finally {
      setDrafting(false);
    }
  }

  function chooseCountry(code: MarketCode) {
    setIsOther(false);
    setInternalCountry(code);
    onCountryChange?.(code);
    setError(null);
  }

  async function goNext() {
    setError(null);
    if (step === STEP_WHERE && isOther && !otherCountry) {
      setError("Choose your country from the list.");
      return;
    }
    if (step === STEP_WHAT && customMode) {
      const text = customText.trim();
      if (text.length < 12) {
        setError("Tell us a little more about what you need, in your own words.");
        return;
      }
      if (!customDraft || customDraft.from !== text) {
        // First Continue writes the brief and shows it; the next one moves on.
        await writeCustomBrief(text);
        return;
      }
      if (customDraft.title.trim().length < 3 || details.trim().length < 12) {
        setError("Give the job a short title and a description pilots can quote from.");
        return;
      }
    }
    if (step === STEP_WHAT && !customMode && !service) {
      setError("Choose a service to continue.");
      return;
    }
    if (step === STEP_WHERE) {
      if (siteQuery.length < 2) {
        setError("Enter the city or postcode of the job site.");
        locationRef.current?.focus();
        return;
      }
      const check = siteCheck ?? (await checkSite(siteKey, countryKey, siteQuery));
      if (check.status === "missing") {
        // The reason is shown under the field; bring it into view on small screens.
        locationRef.current?.focus();
        locationRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
    }
    setStep((s) => Math.min(STEP_POST, s + 1));
  }

  function goBack() {
    setError(null);
    setStep((s) => Math.max(1, s - 1));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < STEP_POST) {
      void goNext();
      return;
    }
    if (isOther && !otherCountry) {
      setStep(STEP_WHERE);
      setError("Choose your country from the list.");
      return;
    }
    if (customMode ? !customDraft || details.trim().length < 12 : !service) {
      setStep(STEP_WHAT);
      setError(customMode ? "Describe the job you need." : "Choose the service you need.");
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
          service_slug: customMode ? customDraft?.service : service,
          custom: customMode || undefined,
          custom_title: customMode ? customDraft?.title.trim() : undefined,
          job_location_query: location,
          // A site the form has already placed is not looked up a second time.
          job_latitude: foundSite?.latitude,
          job_longitude: foundSite?.longitude,
          urgency,
          project_details: details,
          client_name: name,
          client_email: email,
          client_phone: phone,
          website,
          submission_id: submissionId.current || undefined,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string; field?: string; matched?: number; usedFallback?: boolean; handMatch?: boolean; reference?: string; confirmationSent?: boolean; bids?: PublicBid[] }
        | null;
      if (!response.ok || !data?.ok) {
        if (data?.field === "location") setStep(STEP_WHERE);
        if (data?.field === "project_details") setStep(STEP_WHAT);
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
    {
      label: "Service",
      value: customMode ? (customDraft?.title.trim() ?? "") : (selectedService?.shortName ?? ""),
    },
    { label: "When", value: step > STEP_WHEN || result ? WHEN_LABELS[urgency] : "" },
    {
      label: "Site",
      value: location.trim() ? `${location.trim()}, ${countryLabel}` : isOther && !otherCountry ? "" : countryLabel,
    },
    {
      label: "Estimate",
      value: estimate ?? ((customMode ? customDraft : isOther && service) ? "Quote on request" : ""),
    },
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
            HOME_CLAIMS.replyTime
              ? "First reply usually within 30 minutes in working hours. Pilots contact you directly."
              : "Pilots contact you directly.",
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
        <div className="mt-5 rounded-xl border border-brand-400/40 bg-brand-500/10 p-4">
          <p className="readout-label !text-brand-300">Next: your quotes dashboard</p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
            {result.confirmationSent ? (
              <>
                We have emailed <span className="text-white">{email}</span> a private link to your free account. Open it
                to see every quote side by side and choose your pilot. No password needed.
              </>
            ) : (
              <>See every quote side by side and choose your pilot in your free account. No password needed.</>
            )}
          </p>
          <a href={`/account?email=${encodeURIComponent(email)}`} className="btn-secondary mt-3 !min-h-[44px] !py-2">
            Go to my quotes
          </a>
        </div>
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
            setStep(STEP_WHAT);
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
          {showSubtitle && (
            <p className="mt-1 text-sm text-slate-400">
              Free for clients. No obligation.{" "}
              {isOther ? "Licensed" : `${market.regulatorShort} licensed`}, insured pilots.
            </p>
          )}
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
        {step === STEP_WHERE && (
          <div className="space-y-4">
            <div className="relative">
              <label htmlFor={`${id}-location`} className="label">
                Where is the job? Address or {isOther ? "postal code" : market.postalCodeLabel.toLowerCase()}
              </label>
              <input
                id={`${id}-location`}
                ref={locationRef}
                className={`input ${siteCheck?.status === "missing" ? "!border-red-500/70" : ""}`}
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setSuggestOpen(true);
                  setLocateNote(null);
                  setError(null);
                }}
                onFocus={() => setSuggestOpen(true)}
                onBlur={() => {
                  setSuggestOpen(false);
                  if (siteKey && !siteCheck) void checkSite(siteKey, countryKey, siteQuery);
                }}
                onKeyDown={(e) => {
                  if (!showSuggestions) return;
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    const move = e.key === "ArrowDown" ? 1 : -1;
                    setActiveSuggestion((i) => (i + move + suggestions.length) % suggestions.length);
                  } else if (e.key === "Enter" && activeSuggestion >= 0) {
                    e.preventDefault();
                    pickSuggestion(suggestions[activeSuggestion]);
                  } else if (e.key === "Escape") {
                    setSuggestOpen(false);
                  }
                }}
                role="combobox"
                aria-expanded={showSuggestions}
                aria-controls={`${id}-location-list`}
                aria-autocomplete="list"
                aria-activedescendant={
                  showSuggestions && activeSuggestion >= 0 ? `${id}-location-option-${activeSuggestion}` : undefined
                }
                aria-invalid={siteCheck?.status === "missing" ? true : undefined}
                aria-describedby={`${id}-location-status`}
                placeholder={
                  isOther
                    ? "e.g. your city or postal code"
                    : `e.g. ${market.cities[0].name} or ${market.postalCodePlaceholder.replace(/^e\.g\.\s*/, "")}`
                }
                autoComplete="off"
                maxLength={160}
              />
              {showSuggestions && (
                <ul
                  id={`${id}-location-list`}
                  role="listbox"
                  aria-label="Suggested addresses"
                  className="absolute inset-x-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 py-1 shadow-xl shadow-black/40"
                >
                  {suggestions.map((item, index) => (
                    <li
                      key={item.label}
                      id={`${id}-location-option-${index}`}
                      role="option"
                      aria-selected={index === activeSuggestion}
                      // Keep the field focused so the tap lands before the list closes.
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickSuggestion(item)}
                      className={`flex min-h-[44px] cursor-pointer items-center px-3.5 py-2 text-sm text-slate-100 ${
                        index === activeSuggestion ? "bg-brand-500/15" : "hover:bg-slate-800"
                      }`}
                    >
                      {item.label}
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={locateMe}
                disabled={locating}
                className="mt-1 flex min-h-[44px] items-center gap-2 text-sm font-medium text-brand-300 hover:text-brand-200 disabled:opacity-60"
              >
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <circle cx="10" cy="10" r="5.2" />
                  <circle cx="10" cy="10" r="1.4" fill="currentColor" stroke="none" />
                  <path d="M10 1.8v3M10 15.2v3M1.8 10h3M15.2 10h3" strokeLinecap="round" />
                </svg>
                {locating ? "Finding your location..." : "Use my current location"}
              </button>
              <div id={`${id}-location-status`} aria-live="polite" className="min-h-[1.5rem] text-sm leading-snug">
                {locateNote ? (
                  <p className="text-amber-200">{locateNote}</p>
                ) : siteChecking ? (
                  <p className="flex items-center gap-2 text-slate-400">
                    <span className="dj-blink h-1.5 w-1.5 rounded-full bg-brand-400" aria-hidden="true" />
                    Checking the site...
                  </p>
                ) : siteCheck?.status === "found" ? (
                  <p className="flex items-start gap-2 text-emerald-300">
                    <span aria-hidden="true">✓</span>
                    <span>
                      Site found: <span className="text-slate-100">{siteCheck.site.label}</span>
                    </span>
                  </p>
                ) : siteCheck?.status === "missing" ? (
                  <p role="alert" className="text-red-300">
                    {siteCheck.message}
                  </p>
                ) : siteCheck?.status === "unplaced" ? (
                  <p className="text-amber-200">{siteCheck.message}</p>
                ) : null}
              </div>
            </div>
              <fieldset>
                <legend className="label">Country</legend>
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
                    Pilots in {market.nameInSentence} give their {market.regulator} details and confirm
                    {" "}{market.insurance} cover when they join. Pro Verified pilots have their documents checked by our team.
                  </p>
                )}
              </fieldset>
          </div>
        )}

        {step === STEP_WHEN && (
          <div>
            <fieldset>
              <legend className="label">When do you need it?</legend>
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
          </div>
        )}

        {step === STEP_WHAT && (
          <fieldset>
            <legend className="label">
              What do you need in {countryInSentence}?
            </legend>
            <div className="space-y-2">
              {CORE_SERVICE_LIST.map((s) => renderServiceOption(s))}
            </div>
            <details className="group mt-2" open={showMoreServices}>
              <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between rounded-xl border border-dashed border-slate-700 px-3.5 text-sm font-medium text-slate-300 hover:border-slate-500">
                More services ({MORE_SERVICE_LIST.length})
                <span className="text-brand-300 transition group-open:rotate-45" aria-hidden="true">
                  +
                </span>
              </summary>
              <div className="mt-2 space-y-2">
                {MORE_SERVICE_LIST.map((s) => renderServiceOption(s))}
              </div>
            </details>
            <button
              type="button"
              onClick={() => {
                setCustomMode(true);
                setError(null);
              }}
              aria-pressed={customMode}
              className={`mt-2 flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                customMode
                  ? "border-brand-400 bg-brand-500/10"
                  : "border-slate-700 bg-slate-950/40 hover:border-slate-500"
              }`}
            >
              <span>
                <span className="block text-sm font-medium text-slate-100">Something else? Describe it</span>
                <span className="block text-xs text-slate-400">
                  A wedding, an event, a property video, anything a drone can do.
                </span>
              </span>
              <span className="shrink-0 text-xs text-slate-400">Quote on request</span>
            </button>
            {customMode && (
              <div className="dj-rise mt-3 space-y-3">
                <div>
                  <label htmlFor={`${id}-custom`} className="label">
                    Tell us what you need, in your own words
                  </label>
                  <textarea
                    id={`${id}-custom`}
                    className="input min-h-[6rem]"
                    value={customText}
                    onChange={(e) => {
                      setCustomText(e.target.value);
                      setError(null);
                    }}
                    placeholder="For example: drone video and photos of our outdoor wedding in June, about 80 guests, ceremony and the group shot."
                    maxLength={1500}
                    autoFocus
                  />
                  {!customDraft && (
                    <p className="mt-1.5 text-xs text-slate-400">
                      Press Write my brief and we will write it up as a clear brief for pilots. You can edit it before it goes out.
                    </p>
                  )}
                </div>
                {drafting && (
                  <p className="readout flex items-center gap-2 text-xs text-brand-300" role="status">
                    <span className="dj-blink h-1.5 w-1.5 rounded-full bg-brand-400" aria-hidden="true" />
                    Writing your brief...
                  </p>
                )}
                {customDraft && !drafting && (
                  <div className="rounded-xl border border-slate-700 bg-slate-950/50 p-3.5" role="status">
                    <p className="readout-label !text-brand-300">
                      {customDraft.ai ? "Your brief, written up for pilots" : "Your brief"}
                    </p>
                    <label htmlFor={`${id}-custom-title`} className="label mt-3">
                      Job title
                    </label>
                    <input
                      id={`${id}-custom-title`}
                      className="input"
                      value={customDraft.title}
                      onChange={(e) => setCustomDraft({ ...customDraft, title: e.target.value })}
                      maxLength={90}
                    />
                    <label htmlFor={`${id}-custom-brief`} className="label mt-3">
                      What pilots will read
                    </label>
                    <textarea
                      id={`${id}-custom-brief`}
                      className="input min-h-[6.5rem]"
                      value={details}
                      onChange={(e) => setDetails(e.target.value)}
                      maxLength={2000}
                    />
                    {customDraft.question && (
                      <p className="mt-2 text-xs leading-relaxed text-amber-200">
                        Pilots will want to know: {customDraft.question} Add it above if you can.
                      </p>
                    )}
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      {customService
                        ? `This matches our ${customService.keyword} service, so pilots who offer it near you see it first.`
                        : "We share this with every pilot near your site, whatever they usually do."}
                      {estimate && customService ? ` Typical price: ${estimate}.` : ""}
                    </p>
                    {customDraft.ai && (
                      <button
                        type="button"
                        onClick={() => keepOwnWords(customText.trim())}
                        className="mt-2 text-xs font-medium text-brand-300 hover:text-brand-200"
                      >
                        Use my own words instead
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            {selectedService && (
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                {estimate ? "Typical single-site price. " : ""}
                {selectedService.typicalTurnaround}. Your quotes will be exact.
              </p>
            )}
            {!customMode && (
              <div className="mt-4">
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
            )}
          </fieldset>
        )}

        {step === STEP_POST && (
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
              What happens next: your brief goes to licensed pilots near the site straight away, and
              you get a confirmation email. Your name, email and phone go only to the pilots who
              quote you, so they can contact you.
              {HOME_CLAIMS.replyTime ? " First replies often come within 30 minutes in working hours." : ""}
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
        {step < STEP_POST ? (
          <button
            key="next"
            type="button"
            onClick={() => void goNext()}
            className="btn-primary"
            disabled={(step === STEP_WHERE && siteChecking) || drafting}
          >
            {step === STEP_WHERE && siteChecking
              ? "Checking site..."
              : drafting
                ? "Writing your brief..."
                : step === STEP_WHAT && customMode && (!customDraft || customDraft.from !== customText.trim())
                  ? "Write my brief"
                  : "Continue"}
          </button>
        ) : (
          <button key="submit" type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? "Dispatching..." : "Send my brief"}
          </button>
        )}
      </div>
      {step === STEP_POST && (
        <p className="mt-3 text-xs text-slate-500">
          By sending, you agree to our <a href="/terms" className="underline">Terms</a> and we share your brief with matching pilots as
          explained in our <a href="/privacy" className="underline">Privacy Policy</a>.
        </p>
      )}
    </form>
  );
}
