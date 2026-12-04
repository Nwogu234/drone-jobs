/**
 * Google Ads tracking, with consent first.
 *
 * Two separate things happen here:
 *
 * 1. Ad click details (gclid and the utm_* tags our ads put on their links)
 *    are read from the address bar and kept in memory only. Nothing is stored
 *    on the visitor's device. When they send a quote request, the details go
 *    to our server with it, so we can count real job requests per keyword
 *    whether or not the visitor accepted cookies.
 *
 * 2. The Google Ads tag (which sets advertising cookies) only loads after the
 *    visitor presses Accept on the cookie banner. Under PECR advertising
 *    cookies always need consent; the 2025 Data (Use and Access) Act did not
 *    change that (ICO guidance on online advertising, October 2026).
 *
 * Everything is switched off unless NEXT_PUBLIC_GOOGLE_ADS_ID is set.
 */

export const GOOGLE_ADS_ID = (process.env.NEXT_PUBLIC_GOOGLE_ADS_ID ?? "").trim();
/** The conversion label for "quote request sent", from Google Ads > Goals > Conversions. */
const QUOTE_LABEL = (process.env.NEXT_PUBLIC_GOOGLE_ADS_QUOTE_LABEL ?? "").trim();
/** Optional second conversion: a pilot finished signing up. */
const PILOT_LABEL = (process.env.NEXT_PUBLIC_GOOGLE_ADS_PILOT_LABEL ?? "").trim();

export const ADS_ENABLED = /^AW-\d{6,}$/.test(GOOGLE_ADS_ID);

export const CONSENT_KEY = "had-cookie-choice";
export const CONSENT_EVENT = "had:cookie-choice";
export const OPEN_SETTINGS_EVENT = "had:open-cookie-settings";

export type ConsentChoice = "accepted" | "rejected";

export interface AdClick {
  gclid?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  adGroup?: string;
  keyword?: string;
  landing?: string;
}

let captured: AdClick | null | undefined;

function clean(value: string | null, max = 120): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim().slice(0, max);
  return trimmed || undefined;
}

/**
 * Reads the ad click details from the first page the visitor landed on.
 * Kept in memory, so it survives moving between pages in the same tab and is
 * gone when the tab closes.
 */
export function captureAdClick(): AdClick | null {
  if (captured !== undefined) return captured;
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const click: AdClick = {
      gclid: clean(params.get("gclid") ?? params.get("gbraid") ?? params.get("wbraid"), 200),
      source: clean(params.get("utm_source"), 40),
      medium: clean(params.get("utm_medium"), 40),
      campaign: clean(params.get("utm_campaign")),
      adGroup: clean(params.get("utm_content")),
      keyword: clean(params.get("utm_term")),
      landing: clean(window.location.pathname, 200),
    };
    const fromAd = Boolean(click.gclid) || click.medium === "cpc" || click.medium === "paid";
    captured = fromAd ? click : null;
  } catch {
    captured = null;
  }
  return captured;
}

let memoryChoice: ConsentChoice | null = null;

/** Saves the visitor's cookie choice (kept in memory too, for browsers that block storage). */
export function saveConsent(choice: ConsentChoice): void {
  memoryChoice = choice;
  try {
    window.localStorage.setItem(CONSENT_KEY, choice);
  } catch {
    // Private windows can block storage; the choice still applies to this visit.
  }
}

export function readConsent(): ConsentChoice | null {
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    if (value === "accepted" || value === "rejected") return value;
  } catch {
    // fall through to the in-memory choice
  }
  return memoryChoice;
}

type Gtag = (...args: unknown[]) => void;

function gtag(): Gtag | null {
  const w = window as unknown as { gtag?: Gtag };
  return typeof w.gtag === "function" ? w.gtag : null;
}

let loaded = false;

/** Loads Google's tag. Only call this after the visitor accepted. */
export function loadGoogleAds(): void {
  if (!ADS_ENABLED || loaded || typeof window === "undefined") return;
  loaded = true;
  const w = window as unknown as { dataLayer: unknown[]; gtag: Gtag };
  w.dataLayer = w.dataLayer || [];
  w.gtag = function gtagShim() {
    // Google's tag reads the arguments object itself, not an array.
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer.push(arguments);
  };
  // Consent Mode v2: measurement only. No remarketing lists, no analytics cookies.
  w.gtag("consent", "default", {
    ad_storage: "granted",
    ad_user_data: "granted",
    ad_personalization: "denied",
    analytics_storage: "denied",
  });
  w.gtag("js", new Date());
  // The landing address still carries the gclid if the visitor accepted after
  // moving to another page, so Google can link the click to the conversion.
  const click = captureAdClick();
  const config: Record<string, unknown> = { allow_ad_personalization_signals: false };
  if (click?.gclid && click.landing && !window.location.search.includes("gclid")) {
    config.page_location = `${window.location.origin}${click.landing}?gclid=${encodeURIComponent(click.gclid)}`;
  }
  w.gtag("config", GOOGLE_ADS_ID, config);
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GOOGLE_ADS_ID)}`;
  document.head.appendChild(script);
}

/** Tells Google Ads a conversion happened, but only for visitors who accepted. */
export function trackConversion(kind: "quote" | "pilot", transactionId?: string): void {
  if (!ADS_ENABLED || typeof window === "undefined") return;
  if (readConsent() !== "accepted") return;
  const label = kind === "quote" ? QUOTE_LABEL : PILOT_LABEL;
  if (!label) return;
  loadGoogleAds();
  const send = gtag();
  if (!send) return;
  send("event", "conversion", {
    send_to: `${GOOGLE_ADS_ID}/${label}`,
    ...(transactionId ? { transaction_id: transactionId } : {}),
  });
}
