import { createHmac, timingSafeEqual } from "crypto";
import { absoluteUrl } from "@/config/site";
import { isMarketCode, type MarketCode } from "@/config/markets";
import { isServiceSlug } from "@/config/services";
import { cleanMultiline, cleanString, isEmail, normalizeUrl } from "@/lib/validation";

/**
 * Pre-built pilot profiles ("prospects") and the rules for contacting them.
 * Tables: supabase/outreach.sql. Plan and email copy: docs/outreach.md.
 */

export type LegalForm = "company" | "sole_trader" | "partnership" | "unknown";
export type ProspectStatus = "ready" | "emailed" | "claimed";

export interface Prospect {
  id: string;
  created_at: string;
  /** A launch market, any other ISO country, or null when the source did not say. */
  country_code: string | null;
  business_name: string;
  legal_form: LegalForm;
  company_number: string | null;
  licence_ref: string | null;
  city: string | null;
  region: string | null;
  website: string | null;
  website_domain: string | null;
  business_email: string | null;
  email_source_url: string | null;
  phone: string | null;
  specialties: string[];
  summary: string | null;
  sources: string[];
  status: ProspectStatus;
  emailed_at: string | null;
  email_count: number;
  claimed_at: string | null;
  claimed_pilot_id: string | null;
  notes: string | null;
  /** Job Radar leads this draft was built from, e.g. "S1-16". */
  lead_ids?: string[];
  /** Random key for a private link made in the database (Job Radar drafts). */
  link_key?: string | null;
  /** True: never email this draft automatically. */
  outreach_hold?: boolean;
}

/** The founder offer made to every business that claims its profile. */
export const FOUNDER_OFFER = {
  commissionFreeYears: 5,
  /** Same number the credits system gives Founding Pilots. */
  founderCredits: 30,
  claimWindowDays: 14,
} as const;

export function commissionFreeUntil(from = new Date()): string {
  const until = new Date(from);
  until.setFullYear(until.getFullYear() + FOUNDER_OFFER.commissionFreeYears);
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(until);
}

// -----------------------------------------------------------------------------
// Private links. A link is "<prospect id>.<signature>", so nothing secret is
// stored in the database and a link cannot be guessed from the id.
// -----------------------------------------------------------------------------

function linkSecret(): string | null {
  return (
    process.env.OUTREACH_LINK_SECRET ||
    process.env.SUPABASE_APP_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    null
  );
}

function sign(id: string, secret: string): string {
  return createHmac("sha256", secret).update(`prospect-link:v1:${id}`).digest("base64url").slice(0, 32);
}

export function prospectToken(id: string): string {
  const secret = linkSecret();
  if (!secret) throw new Error("OUTREACH_LINK_SECRET is not set");
  return `${id}.${sign(id, secret)}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns the prospect id when the token is genuine, otherwise null. */
export function verifyProspectToken(token: unknown): string | null {
  if (typeof token !== "string" || token.length > 120) return null;
  const [id, signature] = token.split(".");
  const secret = linkSecret();
  if (!id || !signature || !secret || !UUID.test(id)) return null;
  const expected = Buffer.from(sign(id, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return id.toLowerCase();
}

const LINK_KEY = /^r[0-9a-f]{32}$/;

/** Drafts from Job Radar leads have a random key instead of a signed id. Returns it, or null. */
export function prospectLinkKey(token: unknown): string | null {
  return typeof token === "string" && LINK_KEY.test(token) ? token : null;
}

/** Signed reference to a job brief, used to show that job on a claim page. */
export function jobToken(briefId: string): string {
  const secret = linkSecret();
  if (!secret) throw new Error("OUTREACH_LINK_SECRET is not set");
  return `${briefId}.${createHmac("sha256", secret).update(`job-link:v1:${briefId}`).digest("base64url").slice(0, 24)}`;
}

export function verifyJobToken(token: unknown): string | null {
  if (typeof token !== "string" || token.length > 120) return null;
  const [id] = token.split(".");
  if (!id || !UUID.test(id)) return null;
  try {
    const expected = Buffer.from(jobToken(id));
    const actual = Buffer.from(token);
    return expected.length === actual.length && timingSafeEqual(expected, actual) ? id.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function claimUrl(id: string, briefId?: string): string {
  if (briefId) return absoluteUrl(`/claim/${prospectToken(id)}?job=${encodeURIComponent(jobToken(briefId))}`);
  return absoluteUrl(`/claim/${prospectToken(id)}`);
}

export function unsubscribeUrl(id: string): string {
  return absoluteUrl(`/api/unsubscribe?t=${encodeURIComponent(prospectToken(id))}`);
}

// -----------------------------------------------------------------------------
// Who may receive a cold email. This is the legal gate: the export only ever
// includes prospects where this returns ok.
// -----------------------------------------------------------------------------

/** Markets in the first outreach wave and the rule that applies in each. */
export const OUTREACH_RULES: Record<MarketCode, { open: boolean; rule: string }> = {
  uk: { open: true, rule: "PECR: limited companies and LLPs only. Sole traders and partnerships need consent first." },
  ie: { open: true, rule: "ePrivacy Regulations: companies only. Sole traders need consent first." },
  ca: { open: true, rule: "CASL implied consent: the address must be published by the business itself, with no 'no marketing' note, and the email must be about their work." },
  au: { open: true, rule: "Spam Act inferred consent: the address must be published by the business itself, and the email must be about their work." },
  de: { open: false, rule: "UWG section 7: cold email to businesses needs prior consent. Not emailed." },
  za: { open: false, rule: "POPIA section 69: direct marketing email needs consent. Held for now." },
  ae: { open: false, rule: "Held until the first wave has results." },
  ng: { open: false, rule: "Held until the first wave has results." },
  us: {
    open: true,
    rule: "CAN-SPAM: business email is allowed without prior consent if it is honest about the sender and subject, says it is an advertisement, gives a postal address and a working opt-out honoured within 10 business days. We also only use an address the business published on its own website, and skip sites that say they do not want their addresses used.",
  },
};

export const MAX_EMAILS_PER_PROSPECT = 3;

export interface Eligibility {
  ok: boolean;
  reason: string;
}

function hostOf(url: string | null | undefined): string | null {
  try {
    return new URL(url ?? "").hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function sameSite(host: string | null, domain: string | null | undefined): boolean {
  if (!host || !domain) return false;
  const d = domain.toLowerCase().replace(/^www\./, "");
  return host === d || host.endsWith(`.${d}`);
}

/**
 * Canada, Australia and the US (F26): the address must sit on the business's own
 * domain and the page it was found on must be the business's own website. A
 * source link on someone else's site, or an off-domain address, goes to a
 * person to check instead of being emailed.
 */
export function publishedByBusiness(
  prospect: Pick<Prospect, "business_email" | "email_source_url" | "website_domain">,
): boolean {
  const emailDomain = prospect.business_email?.split("@")[1]?.toLowerCase() ?? null;
  return (
    Boolean(prospect.email_source_url) &&
    sameSite(emailDomain, prospect.website_domain) &&
    sameSite(hostOf(prospect.email_source_url), prospect.website_domain)
  );
}

const JUNK_NAME = /^(home(\s*page)?|welcome|about(\s+us)?|contact(\s+us)?|services?|index|untitled|default|page)$/i;
const NAME_NOISE = /[|]|^(call|visit|welcome to|hire)\s/i;
const DRONE_WORD = /\b(drones?|uavs?|uas|rpas|rpa|unmanned|aerial|fpv|quadcopter)\b/i;
const SERVICE_WORD = /\b(survey\w*|inspect\w*|photograph\w*|video\w*|film\w*|mapping|cinemat\w*|thermal|lidar|spray\w*|roof\w*|imag\w*)\b/i;
const NOT_A_PILOT = /\b(marketplace|get free quotes|munition\w*|counter[- ]?uas|c-uas|components|spare parts|for sale|leasing|security guard\w*)\b/i;

/**
 * Drafts the finder or job rescue built from a page that was not really a
 * drone service business, or whose name came out wrong. They are never emailed.
 */
export function poorMatchReason(p: Pick<Prospect, "business_name" | "summary" | "specialties">): string | null {
  const name = p.business_name.trim();
  const summary = p.summary ?? "";
  if (name.length < 3 || JUNK_NAME.test(name) || NAME_NOISE.test(name)) {
    return "Poor match: the business name was read wrongly from its website";
  }
  if (NOT_A_PILOT.test(`${name} ${summary}`)) return "Poor match: not a drone service business (shop, marketplace or similar)";
  if (!DRONE_WORD.test(`${name} ${summary}`) && p.specialties.length < 2) {
    return "Poor match: nothing shows it offers drone work";
  }
  if (!p.specialties.length && !SERVICE_WORD.test(summary)) return "Poor match: no drone services found on its website";
  return null;
}

export function emailEligibility(prospect: Prospect, suppressed: Set<string>): Eligibility {
  if (prospect.status === "claimed") return { ok: false, reason: "Already claimed" };
  if (prospect.outreach_hold) return { ok: false, reason: "On hold: found by the Job Radar, contacted by hand only" };
  if (!isMarketCode(prospect.country_code)) return { ok: false, reason: "Country unknown or not one we email" };
  const rule = OUTREACH_RULES[prospect.country_code];
  const poor = poorMatchReason(prospect);
  if (poor) return { ok: false, reason: poor };
  if (!prospect.business_email) return { ok: false, reason: "No business email" };
  if (suppressed.has(prospect.business_email.toLowerCase())) return { ok: false, reason: "Opted out" };
  if (prospect.website_domain && suppressed.has(prospect.website_domain)) return { ok: false, reason: "Opted out" };
  if (!rule.open) return { ok: false, reason: rule.rule };
  if (prospect.email_count >= MAX_EMAILS_PER_PROSPECT) return { ok: false, reason: "Sequence finished" };
  if ((prospect.country_code === "uk" || prospect.country_code === "ie") && prospect.legal_form !== "company") {
    return { ok: false, reason: "Not a company: needs consent first" };
  }
  if ((prospect.country_code === "ca" || prospect.country_code === "au" || prospect.country_code === "us") && !publishedByBusiness(prospect)) {
    return { ok: false, reason: "No proof the business published this address on its own website: check by hand" };
  }
  return { ok: true, reason: "Can be emailed" };
}

// -----------------------------------------------------------------------------
// CSV import and export
// -----------------------------------------------------------------------------

/** Minimal RFC 4180 parser: quoted fields, escaped quotes, CRLF or LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const input = text.replace(/^﻿/, "");
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  row.push(field);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return rows;
}

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  // Neutralise spreadsheet formulas in exported cells.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export const IMPORT_COLUMNS = [
  "country_code",
  "business_name",
  "legal_form",
  "company_number",
  "licence_ref",
  "city",
  "region",
  "website",
  "business_email",
  "email_source_url",
  "phone",
  "specialties",
  "summary",
  "sources",
] as const;

export type ProspectInput = Omit<
  Prospect,
  | "id" | "created_at" | "status" | "emailed_at" | "email_count" | "claimed_at" | "claimed_pilot_id" | "notes"
  | "lead_ids" | "link_key" | "outreach_hold"
>;

export function domainOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

const LEGAL_SUFFIX =
  /\b(ltd|limited|llp|plc|pty|inc|incorporated|corp|corporation|gmbh|ug|dac|clg|teoranta|cic|llc|fze|fzco|fz-llc)\.?$/i;

function guessLegalForm(raw: string, businessName: string): LegalForm {
  const value = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (value === "company" || value === "sole_trader" || value === "partnership") return value;
  return LEGAL_SUFFIX.test(businessName.trim()) ? "company" : "unknown";
}

/** Turns one CSV row into a clean prospect, or explains why it was skipped. */
export function rowToProspect(record: Record<string, string>): ProspectInput | { error: string } {
  const country = cleanString(record.country_code, 4).toLowerCase();
  if (!isMarketCode(country)) return { error: `unknown country "${record.country_code ?? ""}"` };
  const businessName = cleanString(record.business_name, 120);
  if (businessName.length < 2) return { error: "missing business_name" };

  const email = cleanString(record.business_email, 254).toLowerCase();
  if (email && !isEmail(email)) return { error: `bad email "${email}"` };
  const website = normalizeUrl(record.website) || null;
  const emailSource = normalizeUrl(record.email_source_url) || null;

  const specialties = cleanString(record.specialties, 400)
    .split(/[;|,]/)
    .map((s) => s.trim())
    .filter(isServiceSlug);
  const sources = cleanString(record.sources, 2000)
    .split(/[\s;|]+/)
    .map((s) => normalizeUrl(s))
    .filter(Boolean);

  return {
    country_code: country,
    business_name: businessName,
    legal_form: guessLegalForm(cleanString(record.legal_form, 20), businessName),
    company_number: cleanString(record.company_number, 40) || null,
    licence_ref: cleanString(record.licence_ref, 80) || null,
    city: cleanString(record.city, 100) || null,
    region: cleanString(record.region, 100) || null,
    website,
    website_domain: domainOf(website),
    business_email: email || null,
    email_source_url: emailSource,
    phone: cleanString(record.phone, 40) || null,
    specialties: Array.from(new Set(specialties)),
    summary: cleanMultiline(record.summary, 600) || null,
    sources: Array.from(new Set(sources)),
  };
}
