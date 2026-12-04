import type { SupabaseClient } from "@supabase/supabase-js";
import { absoluteUrl } from "@/config/site";
import type { LegalForm } from "@/lib/outreach";
import { domainOf, rowToProspect } from "@/lib/outreach";
import { loadSuppressions } from "@/lib/outreach-db";
import { MARKETS, type MarketCode } from "@/config/markets";

/**
 * Automatic prospect finder. Runs from the daily cron (/api/cron/prospects)
 * or the admin "Run finder now" button.
 *
 * 1. Discover: read public registers (Australia's CASA ReOC holders list and
 *    ABN Lookup, UK Companies House, Ireland's CRO open data) and queue each business
 *    as a candidate. Canada, South Africa, Nigeria, the UAE and Germany have
 *    no usable register, so a small daily web-search sweep finds drone
 *    businesses' own websites there (needs BRAVE_SEARCH_API_KEY).
 * 2. Enrich: for a few candidates per run, find the business's own website,
 *    check it is a drone business, read its services and the contact email
 *    it publishes, and add it as a private draft profile.
 *
 * A web search is only used to find a business's own website; nothing from
 * the search result itself is stored. It never uses maps listings, social
 * networks or guessed email addresses, and it respects each website's robots.txt.
 */

const USER_AGENT = `HireADroneDirectoryBot/1.0 (+${absoluteUrl("/")})`;
const CASA_LIST =
  "https://www.casa.gov.au/drones/remotely-piloted-aircraft-operators-certificate/remotely-piloted-aircraft-operators-certificate-reoc-holders";
const CASA_PAGES = 210;
const CH_API = "https://api.company-information.service.gov.uk/advanced-search/companies";
const CH_TERMS = ["drone", "drones", "aerial", "uav", "rpas", "unmanned"];
const CH_PAGE_SIZE = 100;
const ABN_API = "https://abr.business.gov.au/json/MatchingNames.aspx";
const ABN_TERMS = ["drone", "drones", "aerial", "uav", "rpas", "unmanned aerial"];

export interface Candidate {
  source: "casa" | "companies_house" | "abn" | "cro" | "web";
  source_ref: string;
  country_code: MarketCode;
  business_name: string;
  legal_form: LegalForm;
  company_number: string | null;
  licence_ref: string | null;
  city: string | null;
  region: string | null;
  source_url: string;
}

export interface FinderReport {
  discovered: number;
  checked: number;
  added: number;
  /** Web searches used this run (each costs a little of the Brave allowance). */
  searches: number;
  notes: string[];
}

/**
 * Brave's free allowance is about US$5 a month (roughly 1,000 searches).
 * Four finder runs a day x 7 searches stays under it with room for job rescue.
 */
export const SEARCHES_PER_RUN = 7;

// -----------------------------------------------------------------------------
// Web search (Brave). Used only to find a business's own website.
// -----------------------------------------------------------------------------

export const SKIP_HOSTS =
  /(facebook|instagram|linkedin|youtube|twitter|x\.com|tiktok|pinterest|yell|checkatrade|yelp|trustpilot|bark\.com|gumtree|google|wikipedia|tripadvisor|indeed|reddit|amazon|ebay|hireadrone|drone-jobs|ratedpeople|mybuilder|thomsonlocal|192\.com|freeindex|cylex|hotfrog|yellowpages|truelocal|airtasker|hipages|gov\.|\.gov|caa\.co\.uk|casa\.gov|upwork|fiverr|droners|zeitview|dronebase|glassdoor|alibaba|aliexpress|dji\.com|jumia|olx|kijiji|craigslist|gelbeseiten|dasoertliche|11880|brabys|snupit|vconnect|businesslist|finelib|dubizzle)/i;

const BRAVE_COUNTRY: Record<string, string> = { uk: "GB", ca: "CA", au: "AU", ie: "IE", za: "ZA", de: "DE", ae: "AE", ng: "NG" };

/** Home pages of the businesses a web search returns (directories, social and job sites skipped). */
export async function webSearch(query: string, country: string): Promise<string[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) return [];
  const params = new URLSearchParams({ q: query, count: "20" });
  if (BRAVE_COUNTRY[country]) params.set("country", BRAVE_COUNTRY[country]);
  const result = await fetchText(`https://api.search.brave.com/res/v1/web/search?${params}`, 10000, {
    "X-Subscription-Token": key,
    Accept: "application/json",
  });
  if (!result.ok) throw new Error(`web search HTTP ${result.status}`);
  return searchOrigins(result.text);
}

/** Pulls distinct business home pages out of a Brave search response. */
export function searchOrigins(json: string): string[] {
  const parsed = JSON.parse(json || "{}") as { web?: { results?: { url?: string }[] } };
  const origins = new Set<string>();
  for (const item of parsed.web?.results ?? []) {
    try {
      const url = new URL(item.url ?? "");
      if (!SKIP_HOSTS.test(url.hostname)) origins.add(url.origin + "/");
    } catch {
      // skip
    }
  }
  return Array.from(origins);
}

// -----------------------------------------------------------------------------
// Small helpers
// -----------------------------------------------------------------------------

const MAX_FETCH_BYTES = 600_000;
const MAX_REDIRECTS = 4;

/** True for loopback, private, link-local and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) {
    const [a, b] = v4.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb");
}

/** Refuses any address that is not a public web server (F29). */
async function assertPublicUrl(url: URL): Promise<void> {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only web addresses can be read");
  if (url.port && url.port !== "80" && url.port !== "443") throw new Error("Unusual port refused");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Private address refused");
  const { lookup } = await import("dns/promises");
  const addresses = await lookup(host, { all: true });
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) throw new Error("Private address refused");
}

/**
 * Reads a public web page or API. Follows at most a few redirects, checking
 * each one is a public address, and stops reading after 600 KB (F29).
 */
export async function fetchText(url: string, timeoutMs = 8000, headers: Record<string, string> = {}) {
  const signal = AbortSignal.timeout(timeoutMs);
  let current = new URL(url);
  for (let hop = 0; ; hop += 1) {
    await assertPublicUrl(current);
    const response = await fetch(current, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/json;q=0.9,*/*;q=0.5", ...headers },
      redirect: "manual",
      signal,
      cache: "no-store",
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      if (hop >= MAX_REDIRECTS) throw new Error("Too many redirects");
      current = new URL(location, current);
      continue;
    }
    const type = response.headers.get("content-type") ?? "";
    const text = response.ok && /text|json|html/.test(type) ? await readCapped(response, MAX_FETCH_BYTES) : "";
    return { ok: response.ok, status: response.status, url: current.toString(), text };
  }
}

async function readCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    size += value.length;
    if (size >= maxBytes) {
      await reader.cancel().catch(() => undefined);
      break;
    }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).subarray(0, maxBytes).toString("utf8");
}

function htmlToLines(html: string): string[] {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|dt|dd|tr|span|a|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&#039;|&#39;|&rsquo;/g, "'")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Pty|Ltd|Llp|Plc|Uav|Rpas|Gis|Nsw|Qld|Vic|Wa|Sa|Nt|Act|Tas)\b/g, (m) =>
      ["Pty", "Ltd"].includes(m) ? m : m.toUpperCase(),
    );
}

async function getState(supabase: SupabaseClient, key: string): Promise<string | null> {
  const { data } = await supabase.from("outreach_state").select("value").eq("key", key).maybeSingle();
  return (data?.value as string | undefined) ?? null;
}

async function setState(supabase: SupabaseClient, key: string, value: string) {
  await supabase.from("outreach_state").upsert({ key, value }, { onConflict: "key" });
}

async function queue(supabase: SupabaseClient, candidates: Candidate[]): Promise<number> {
  if (!candidates.length) return 0;
  const { error, count } = await supabase
    .from("prospect_candidates")
    .upsert(candidates, { onConflict: "source,source_ref", ignoreDuplicates: true, count: "exact" });
  if (error) throw new Error(error.message);
  return count ?? candidates.length;
}

// -----------------------------------------------------------------------------
// Discover: CASA ReOC holders (Australia)
// -----------------------------------------------------------------------------

const AU_STATES = new Set(["NSW", "VIC", "QLD", "WA", "SA", "TAS", "NT", "ACT"]);

/** Parses one page of the CASA list. Entries read: name, "Updated", "Certificate number", CASA.ReOC.n, ..., "Location:", SUBURB STATE. */
export function parseCasaPage(html: string, pageUrl: string): Candidate[] {
  const lines = htmlToLines(html);
  const found: Candidate[] = [];
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^(CASA\.ReOC\.\d+)$/i) ?? lines[i].match(/\b(CASA\.ReOC\.\d+)\b/i);
    if (!match) continue;
    // Name: the nearest line above "Updated: ..." (or above "Certificate number").
    let name = "";
    for (let j = i - 1; j >= Math.max(0, i - 6); j--) {
      if (/^updated:/i.test(lines[j]) && j > 0) {
        name = lines[j - 1];
        break;
      }
    }
    if (!name || /certificate|updated|location/i.test(name)) continue;
    let city: string | null = null;
    let region: string | null = null;
    for (let k = i + 1; k < Math.min(lines.length, i + 14); k++) {
      if (/^location:?$/i.test(lines[k]) || /^location:/i.test(lines[k])) {
        const value = lines[k].replace(/^location:\s*/i, "") || lines[k + 1] || "";
        const parts = value.trim().split(/\s+/);
        const last = parts[parts.length - 1]?.toUpperCase();
        if (last && AU_STATES.has(last)) {
          region = last;
          city = titleCase(parts.slice(0, -1).join(" ")) || null;
        } else city = titleCase(value) || null;
        break;
      }
      if (/CASA\.ReOC\./i.test(lines[k])) break;
    }
    const isCompany = /\b(PTY|LTD|LIMITED|INC|CORPORATION|TRUST)\b/i.test(name);
    // Individuals in the register are skipped: we only approach businesses.
    if (!isCompany) continue;
    found.push({
      source: "casa",
      source_ref: match[1],
      country_code: "au",
      business_name: titleCase(name),
      legal_form: "company",
      company_number: null,
      licence_ref: match[1],
      city,
      region,
      source_url: pageUrl,
    });
  }
  return found;
}

async function discoverCasa(supabase: SupabaseClient, pages: number, notes: string[]): Promise<number> {
  const start = Number(await getState(supabase, "casa_page")) || 0;
  let added = 0;
  let page = start;
  for (let n = 0; n < pages; n++) {
    const url = `${CASA_LIST}?page=${page}`;
    try {
      const result = await fetchText(url, 12000);
      const candidates = result.ok ? parseCasaPage(result.text, url) : [];
      if (result.ok && candidates.length === 0 && page > 0) {
        page = 0; // past the last page: start again from the top next time
        continue;
      }
      added += await queue(supabase, candidates);
    } catch (error) {
      notes.push(`CASA page ${page}: ${error instanceof Error ? error.message : "failed"}`);
    }
    page = (page + 1) % CASA_PAGES;
  }
  await setState(supabase, "casa_page", String(page));
  return added;
}

// -----------------------------------------------------------------------------
// Discover: Companies House (UK). Needs COMPANIES_HOUSE_API_KEY (free).
// -----------------------------------------------------------------------------

interface ChItem {
  company_name?: string;
  company_number?: string;
  company_status?: string;
  company_type?: string;
  registered_office_address?: { locality?: string; region?: string };
}

async function discoverCompaniesHouse(supabase: SupabaseClient, notes: string[]): Promise<number> {
  const key = process.env.COMPANIES_HOUSE_API_KEY;
  if (!key) {
    notes.push("Companies House skipped: COMPANIES_HOUSE_API_KEY is not set.");
    return 0;
  }
  const [termIndex, startIndex] = ((await getState(supabase, "ch_cursor")) ?? "0:0").split(":").map(Number);
  const term = CH_TERMS[termIndex % CH_TERMS.length];
  const url = `${CH_API}?company_name_includes=${term}&company_status=active&company_type=ltd,llp,plc&size=${CH_PAGE_SIZE}&start_index=${startIndex}`;
  try {
    const result = await fetchText(url, 12000, {
      Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`,
      Accept: "application/json",
    });
    if (!result.ok) throw new Error(`HTTP ${result.status}`);
    const json = JSON.parse(result.text || "{}") as { items?: ChItem[]; hits?: number };
    const items = json.items ?? [];
    const candidates: Candidate[] = items
      .filter((item) => item.company_name && item.company_number && item.company_status === "active")
      .map((item) => ({
        source: "companies_house",
        source_ref: item.company_number!,
        country_code: "uk",
        business_name: titleCase(item.company_name!),
        legal_form: "company",
        company_number: item.company_number!,
        licence_ref: null,
        city: item.registered_office_address?.locality ? titleCase(item.registered_office_address.locality) : null,
        region: item.registered_office_address?.region ?? null,
        source_url: `https://find-and-update.company-information.service.gov.uk/company/${item.company_number}`,
      }));
    const nextStart = startIndex + CH_PAGE_SIZE;
    const done = items.length < CH_PAGE_SIZE || nextStart >= (json.hits ?? 0) || nextStart >= 5000;
    await setState(supabase, "ch_cursor", done ? `${(termIndex + 1) % CH_TERMS.length}:0` : `${termIndex}:${nextStart}`);
    return await queue(supabase, candidates);
  } catch (error) {
    notes.push(`Companies House: ${error instanceof Error ? error.message : "failed"}`);
    return 0;
  }
}

/** Active UK drone companies whose registered office is in or near a place. */
export async function companiesHouseNear(place: string, limit = 40): Promise<Candidate[]> {
  const key = process.env.COMPANIES_HOUSE_API_KEY;
  if (!key || !place.trim()) return [];
  const found = new Map<string, Candidate>();
  for (const term of ["drone", "aerial", "uav"]) {
    const url = `${CH_API}?company_name_includes=${term}&location=${encodeURIComponent(place)}&company_status=active&company_type=ltd,llp,plc&size=50`;
    try {
      const result = await fetchText(url, 10000, {
        Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`,
        Accept: "application/json",
      });
      if (!result.ok) continue;
      const items = ((JSON.parse(result.text || "{}") as { items?: ChItem[] }).items ?? []).filter(
        (item) => item.company_name && item.company_number,
      );
      for (const item of items) {
        found.set(item.company_number!, {
          source: "companies_house",
          source_ref: item.company_number!,
          country_code: "uk",
          business_name: titleCase(item.company_name!),
          legal_form: "company",
          company_number: item.company_number!,
          licence_ref: null,
          city: item.registered_office_address?.locality ? titleCase(item.registered_office_address.locality) : null,
          region: item.registered_office_address?.region ?? null,
          source_url: `https://find-and-update.company-information.service.gov.uk/company/${item.company_number}`,
        });
      }
    } catch {
      // try the next term
    }
    if (found.size >= limit) break;
  }
  return Array.from(found.values()).slice(0, limit);
}

// -----------------------------------------------------------------------------
// Discover: ABN Lookup (Australia). Free GUID from abr.business.gov.au.
// -----------------------------------------------------------------------------

interface AbnName {
  Abn?: string;
  AbnStatus?: string;
  IsCurrent?: boolean;
  Name?: string;
  NameType?: string;
  Postcode?: string;
  State?: string;
}

/** ABN Lookup answers in JSONP ("callback({...})"); strip the wrapper. */
export function parseAbnResponse(text: string): AbnName[] {
  const start = text.indexOf("(");
  const end = text.lastIndexOf(")");
  const body = start >= 0 && end > start ? text.slice(start + 1, end) : text;
  const json = JSON.parse(body || "{}") as { Names?: AbnName[]; Message?: string };
  if (json.Message && !json.Names?.length) throw new Error(json.Message);
  return json.Names ?? [];
}

export function abnCandidates(names: AbnName[]): Candidate[] {
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const item of names) {
    const abn = (item.Abn ?? "").replace(/\s/g, "");
    if (!abn || !item.Name || seen.has(abn)) continue;
    if (item.IsCurrent === false) continue;
    seen.add(abn);
    const state = (item.State ?? "").toUpperCase();
    out.push({
      source: "abn",
      source_ref: abn,
      country_code: "au",
      business_name: titleCase(item.Name),
      legal_form: /\b(pty|ltd|limited)\b/i.test(item.Name) ? "company" : "unknown",
      company_number: abn,
      licence_ref: null,
      city: null,
      region: AU_STATES.has(state) ? state : null,
      source_url: `https://abr.business.gov.au/ABN/View?abn=${abn}`,
    });
  }
  return out;
}

async function discoverAbn(supabase: SupabaseClient, notes: string[]): Promise<number> {
  const guid = process.env.ABN_LOOKUP_GUID;
  if (!guid) {
    notes.push("ABN Lookup skipped: ABN_LOOKUP_GUID is not set.");
    return 0;
  }
  const termIndex = Number((await getState(supabase, "abn_cursor")) ?? "0") || 0;
  const term = ABN_TERMS[termIndex % ABN_TERMS.length];
  const url = `${ABN_API}?name=${encodeURIComponent(term)}&maxResults=200&guid=${encodeURIComponent(guid)}&callback=c`;
  try {
    const result = await fetchText(url, 12000, { Accept: "application/javascript,application/json" });
    if (!result.ok) throw new Error(`HTTP ${result.status}`);
    const candidates = abnCandidates(parseAbnResponse(result.text));
    await setState(supabase, "abn_cursor", String((termIndex + 1) % ABN_TERMS.length));
    return await queue(supabase, candidates);
  } catch (error) {
    notes.push(`ABN Lookup: ${error instanceof Error ? error.message : "failed"}`);
    return 0;
  }
}

// -----------------------------------------------------------------------------
// Discover: Companies Registration Office (Ireland). CRO's open data register
// (CC BY 4.0, updated daily, no key) behind a CKAN SQL endpoint.
// -----------------------------------------------------------------------------

export interface CroItem {
  company_num?: number | string;
  company_name?: string;
  company_status?: string;
  company_type?: string;
  company_address_1?: string | null;
  company_address_2?: string | null;
  company_address_3?: string | null;
  company_address_4?: string | null;
}

/** Town and county: CRO's last address line reads "Town,COUNTY". */
export function croPlace(item: CroItem): { city: string | null; region: string | null } {
  const lines = [item.company_address_1, item.company_address_2, item.company_address_3, item.company_address_4]
    .map((line) => (line ?? "").trim())
    .filter(Boolean);
  const last = lines[lines.length - 1];
  if (!last) return { city: null, region: null };
  const parts = last.split(",").map((part) => part.replace(/^co\.?\s+/i, "").trim()).filter(Boolean);
  const county = parts.length > 1 ? parts[parts.length - 1].replace(/\s+\d+$/, "") : null;
  return { city: parts[0] ? titleCase(parts[0]) : null, region: county ? titleCase(county) : null };
}

export function croCandidates(items: CroItem[]): Candidate[] {
  return items
    .filter(
      (item) =>
        item.company_name &&
        item.company_num !== undefined &&
        /^normal/i.test((item.company_status ?? "").trim()) &&
        /^(ltd|dac|plc)\b/i.test(item.company_type ?? ""),
    )
    .map((item) => {
      const number = String(item.company_num);
      return {
        source: "cro" as const,
        source_ref: number,
        country_code: "ie" as const,
        business_name: titleCase(item.company_name!.replace(/\s+/g, " ")),
        legal_form: "company" as LegalForm,
        company_number: number,
        licence_ref: null,
        ...croPlace(item),
        source_url: "https://opendata.cro.ie/dataset/companies",
      };
    });
}

const CRO_SQL = "https://opendata.cro.ie/api/3/action/datastore_search_sql";
const CRO_RESOURCE = "3fef41bc-b8f4-4b10-8434-ce51c29b1bba";
const CRO_NAME_MATCH = "company_name ~* '\\m(drones?|aerial|uav|uas|rpas|unmanned)\\M'";

async function croQuery(where: string): Promise<CroItem[]> {
  const sql =
    `SELECT company_num, company_name, company_status, company_type, company_address_1, company_address_2, ` +
    `company_address_3, company_address_4 FROM "${CRO_RESOURCE}" WHERE ${CRO_NAME_MATCH} ` +
    `AND company_status LIKE 'Normal%' AND ${where} LIMIT 500`;
  const result = await fetchText(`${CRO_SQL}?sql=${encodeURIComponent(sql)}`, 15000, { Accept: "application/json" });
  if (!result.ok) throw new Error(`HTTP ${result.status}`);
  const json = JSON.parse(result.text || "{}") as { success?: boolean; result?: { records?: CroItem[] } };
  if (!json.success) throw new Error("CRO open data query failed");
  return json.result?.records ?? [];
}

/** All active Irish companies with a drone word in their name (a few dozen), once a week. */
async function discoverCro(supabase: SupabaseClient, notes: string[]): Promise<number> {
  const last = Number((await getState(supabase, "cro_checked_at")) ?? "0");
  if (Date.now() - last < 7 * 24 * 3600_000) return 0;
  try {
    const candidates = croCandidates(await croQuery("true"));
    await setState(supabase, "cro_checked_at", String(Date.now()));
    return await queue(supabase, candidates);
  } catch (error) {
    notes.push(`Irish register: ${error instanceof Error ? error.message : "failed"}`);
    return 0;
  }
}

/** Active Irish drone companies whose registered address mentions a place. */
export async function croNear(place: string, limit = 40): Promise<Candidate[]> {
  const safe = place.replace(/[^\p{L}\s-]/gu, " ").replace(/\s+/g, " ").trim();
  if (safe.length < 3) return [];
  const address = "concat_ws(' ', company_address_1, company_address_2, company_address_3, company_address_4)";
  return croCandidates(await croQuery(`${address} ILIKE '%${safe}%'`)).slice(0, limit);
}

// -----------------------------------------------------------------------------
// Discover: web-search sweep for markets without a usable register
// -----------------------------------------------------------------------------

/** Markets swept by web search. Australia is here while CASA's list only loads in a browser. */
export const SWEEP_MARKETS: MarketCode[] = ["ca", "au", "za", "ng", "ae", "de"];
const SWEEP_QUERIES: Record<string, string[]> = {
  de: ["Drohnen Dienstleister {city}", "Drohnenaufnahmen {city}", "Drohnen Vermessung {city}"],
  default: ["drone services {city}", "drone company {city}", "aerial drone photography {city}"],
};

/** Every (market, city, query) the sweep cycles through, interleaved so each market gets searches every day. */
export function sweepPlan(): { country: MarketCode; city: string; query: string }[] {
  const byMarket = SWEEP_MARKETS.map((code) => {
    const list: { country: MarketCode; city: string; query: string }[] = [];
    for (const query of SWEEP_QUERIES[code] ?? SWEEP_QUERIES.default) {
      for (const c of MARKETS[code].cities) list.push({ country: code, city: c.name, query: query.replace("{city}", c.name) });
    }
    return list;
  });
  const out: { country: MarketCode; city: string; query: string }[] = [];
  for (let i = 0; byMarket.some((list) => i < list.length); i++) {
    for (const list of byMarket) if (i < list.length) out.push(list[i]);
  }
  return out;
}

export function webCandidates(origins: string[], country: MarketCode, city: string): Candidate[] {
  const seen = new Set<string>();
  const unique = origins.filter((origin) => {
    const key = domainOf(origin) ?? origin;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.map((origin) => ({
    source: "web" as const,
    source_ref: domainOf(origin) ?? origin,
    country_code: country,
    business_name: domainOf(origin) ?? origin,
    legal_form: "unknown" as LegalForm,
    company_number: null,
    licence_ref: null,
    city,
    region: null,
    source_url: origin,
  }));
}

async function discoverWeb(supabase: SupabaseClient, searches: number, report: FinderReport): Promise<number> {
  if (!process.env.BRAVE_SEARCH_API_KEY || searches <= 0) return 0;
  const plan = sweepPlan();
  let cursor = Number(await getState(supabase, "web_sweep")) || 0;
  let added = 0;
  for (let n = 0; n < searches; n++) {
    const step = plan[cursor % plan.length];
    cursor = (cursor + 1) % plan.length;
    try {
      report.searches++;
      added += await queue(supabase, webCandidates(await webSearch(step.query, step.country), step.country, step.city));
    } catch (error) {
      report.notes.push(`Web sweep "${step.query}": ${error instanceof Error ? error.message : "failed"}`);
      break;
    }
  }
  await setState(supabase, "web_sweep", String(cursor));
  return added;
}

// -----------------------------------------------------------------------------
// Enrich: find and read the business's own website
// -----------------------------------------------------------------------------

const LEGAL_WORDS =
  /\b(pty|ltd|limited|llp|plc|inc|incorporated|corporation|corp|company|co|the|trust|trustee|for|as|atf|holdings|group|services|australia|uk)\b/gi;

function nameSlugs(name: string): string[] {
  const words = name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(LEGAL_WORDS, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return [];
  const joined = words.join("");
  const hyphen = words.join("-");
  const firstTwo = words.slice(0, 2).join("");
  return Array.from(new Set([joined, hyphen, firstTwo])).filter((s) => s.length >= 4 && s.length <= 40);
}

function guessDomains(candidate: Candidate): string[] {
  const tlds = candidate.country_code === "au" ? ["com.au", "com", "au", "net.au"] : ["co.uk", "com", "uk"];
  return nameSlugs(candidate.business_name).flatMap((slug) => tlds.map((tld) => `${slug}.${tld}`)).slice(0, 8);
}

async function robotsAllows(origin: string): Promise<boolean> {
  try {
    const result = await fetchText(`${origin}/robots.txt`, 4000);
    if (!result.ok) return true;
    let applies = false;
    for (const raw of result.text.split("\n")) {
      const line = raw.split("#")[0].trim();
      const [field, ...rest] = line.split(":");
      const value = rest.join(":").trim();
      if (/^user-agent$/i.test(field)) applies = value === "*" || /hireadrone/i.test(value);
      else if (applies && /^disallow$/i.test(field) && value === "/") return false;
    }
    return true;
  } catch {
    return true;
  }
}

const DRONE_WORDS = /\b(drones?|uavs?|uas|rpas|rpa|unmanned aerial|aerial (survey|photograph|video|inspection|filming|imagery|mapping))\b/i;

/** Keywords for each service the site offers. */
const SERVICE_KEYWORDS: Record<string, RegExp> = {
  "roof-inspection": /roof (inspection|survey)|roofing/i,
  "thermal-solar": /thermal|thermograph|solar (panel|farm|pv|inspection)|infrared/i,
  "construction-progress": /construction (progress|monitoring)|site progress|progress (photo|monitor)/i,
  "aerial-photography": /aerial (photograph|video|filming|media)|real estate (photo|video)|property (photo|video)/i,
  "lidar-topographic": /lidar|topographic|photogrammetry|orthomosaic|land survey|mapping/i,
  "wedding-event-filming": /wedding|event (filming|video)/i,
  "film-tv-production": /film (production|crew)|tv production|cinematograph|broadcast/i,
  "gutter-chimney-inspection": /gutter|chimney/i,
  "facade-inspection": /fa[cç]ade|cladding/i,
  "insurance-claims-survey": /insurance (claim|survey)|loss adjust/i,
  "wind-turbine-inspection": /wind turbine|blade inspection/i,
  "telecom-mast-inspection": /telecom|mast inspection|cell tower|communications tower/i,
  "power-line-inspection": /power ?line|transmission line|pylon|utility inspection/i,
  "bridge-inspection": /bridge inspection|infrastructure inspection/i,
  "confined-space-inspection": /confined space|indoor inspection|elios/i,
  "stockpile-volume-survey": /stockpile|volumetric|volume (survey|calculation)/i,
  "3d-modelling": /3d model|digital twin|point cloud/i,
  "agricultural-survey": /agricultur|crop (health|monitoring)|ndvi|multispectral/i,
  "crop-spraying": /spray(ing)? drone|crop spraying|spot spraying/i,
  "tree-survey": /tree (survey|inspection)|arborist|forestry/i,
};

const ROLE_LOCALS = /^(info|hello|enquiries|enquiry|inquiries|contact|sales|office|admin|bookings|mail|team|studio|ops|operations|quotes|flights?)$/i;
const BAD_EMAIL = /\.(png|jpe?g|gif|svg|webp)$|example\.|sentry|wixpress|godaddy|domain\.com|yourdomain|email\.com|@2x/i;

function pickEmail(emails: string[], siteDomain: string): string | null {
  const clean = Array.from(new Set(emails.map((e) => e.toLowerCase()))).filter((e) => !BAD_EMAIL.test(e));
  const onSite = clean.filter((e) => e.split("@")[1]?.replace(/^www\./, "") === siteDomain);
  return (
    onSite.find((e) => ROLE_LOCALS.test(e.split("@")[0])) ??
    onSite[0] ??
    clean.find((e) => ROLE_LOCALS.test(e.split("@")[0])) ??
    null
  );
}

function extractEmails(html: string): string[] {
  const decoded = html.replace(/&#64;|&#x40;|\[at\]|\(at\)/gi, "@");
  return decoded.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [];
}

function metaDescription(html: string): string | null {
  const match =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{20,400})["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']{20,400})["'][^>]+name=["']description["']/i);
  return match ? match[1].replace(/&amp;/g, "&").replace(/\s+/g, " ").trim() : null;
}

function nameAppearsOn(html: string, candidate: Candidate): boolean {
  const text = html.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (candidate.company_number && text.includes(candidate.company_number.toLowerCase())) return true;
  const slug = nameSlugs(candidate.business_name)[0];
  return Boolean(slug && text.includes(slug));
}

export interface SiteRead {
  website: string;
  /** The site says it is a registered company (Ltd, LLP, company number...). */
  companyHint: boolean;
  phone: string | null;
  email: string | null;
  emailSource: string | null;
  specialties: string[];
  summary: string | null;
  pages: string[];
}

export async function readWebsite(
  candidate: Candidate,
  /** Called when guessing fails; returns false when no web search is left this run. */
  takeSearch?: () => boolean,
): Promise<SiteRead | "no_website" | "not_drone" | "blocked"> {
  let home: { url: string; text: string } | null = null;
  let blocked = false;
  for (const domain of guessDomains(candidate)) {
    try {
      const result = await fetchText(`https://${domain}/`, 6000);
      if (!result.ok || !result.text || !nameAppearsOn(result.text, candidate)) continue;
      const origin = new URL(result.url).origin;
      if (!(await robotsAllows(origin))) {
        blocked = true;
        continue;
      }
      home = { url: result.url, text: result.text };
      break;
    } catch {
      // try the next guess
    }
  }
  if (!home && !blocked && takeSearch && process.env.BRAVE_SEARCH_API_KEY && takeSearch()) {
    home = await findSiteBySearch(candidate);
  }
  if (!home) return blocked ? "blocked" : "no_website";
  return readFromHome(home);
}

/** Searches the business's exact name and keeps the first site that names it. */
async function findSiteBySearch(candidate: Candidate): Promise<{ url: string; text: string } | null> {
  const place = candidate.city ? ` ${candidate.city}` : "";
  let origins: string[] = [];
  try {
    origins = await webSearch(`"${candidate.business_name}"${place}`, candidate.country_code);
  } catch {
    return null;
  }
  for (const origin of origins.slice(0, 3)) {
    try {
      const result = await fetchText(origin, 6000);
      if (!result.ok || !result.text || !nameAppearsOn(result.text, candidate)) continue;
      if (!(await robotsAllows(new URL(result.url).origin))) continue;
      return { url: result.url, text: result.text };
    } catch {
      // try the next result
    }
  }
  return null;
}

/** Reads a site we already know the address of (e.g. from a web search). */
export async function readSiteByUrl(url: string): Promise<(SiteRead & { name: string }) | "no_website" | "not_drone" | "blocked"> {
  try {
    const result = await fetchText(url, 7000);
    if (!result.ok || !result.text) return "no_website";
    const origin = new URL(result.url).origin;
    if (!(await robotsAllows(origin))) return "blocked";
    const home = { url: result.url, text: result.text };
    const read = await readFromHome(home);
    if (typeof read === "string") return read;
    return { ...read, name: siteName(home.text) ?? domainOf(home.url) ?? url };
  } catch {
    return "no_website";
  }
}

function siteName(html: string): string | null {
  const og = html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']{2,80})["']/i);
  if (og) return og[1].trim();
  const title = html.match(/<title[^>]*>([^<]{2,160})<\/title>/i);
  if (!title) return null;
  const parts = title[1].replace(/&amp;/g, "&").split(/\s[|\-–—:]\s/).map((x) => x.trim()).filter(Boolean);
  // Titles are usually "Page | Business": the shortest part is most often the name.
  return parts.sort((x, y) => x.length - y.length)[0] ?? null;
}

async function readFromHome(home: { url: string; text: string }): Promise<SiteRead | "not_drone"> {
  if (!DRONE_WORDS.test(htmlToLines(home.text).join(" "))) return "not_drone";

  const origin = new URL(home.url).origin;
  const siteDomain = domainOf(home.url) ?? "";
  const pages = [{ url: home.url, html: home.text }];
  const contactLinks = Array.from(home.text.matchAll(/href=["']([^"'#]*contact[^"'#]*)["']/gi))
    .map((m) => {
      try {
        return new URL(m[1], origin).toString();
      } catch {
        return "";
      }
    })
    .filter((u) => {
      try {
        return new URL(u).origin === origin;
      } catch {
        return false;
      }
    });
  const extra = Array.from(new Set([...contactLinks, `${origin}/contact`, `${origin}/contact-us`])).slice(0, 2);
  for (const url of extra) {
    try {
      const result = await fetchText(url, 6000);
      if (result.ok && result.text) pages.push({ url: result.url, html: result.text });
    } catch {
      // ignore
    }
  }

  let email: string | null = null;
  let emailSource: string | null = null;
  for (const page of pages) {
    const found = pickEmail(extractEmails(page.html), siteDomain);
    if (found) {
      email = found;
      emailSource = page.url;
      break;
    }
  }

  const allText = pages.map((p) => htmlToLines(p.html).join(" ")).join(" ");
  // Respect an explicit "no marketing / no unsolicited email" note (CASL, Spam Act).
  if (/no (unsolicited|marketing|sales) (emails?|calls|approaches)|do not (send|contact).{0,40}(marketing|sales|solicit)/i.test(allText)) {
    email = null;
    emailSource = null;
  }
  const specialties = Object.entries(SERVICE_KEYWORDS)
    .filter(([, pattern]) => pattern.test(allText))
    .map(([slug]) => slug);

  const phoneMatch = pages.map((p) => p.html.match(/href=["']tel:([+0-9 ()-]{7,24})["']/i)).find(Boolean);
  const companyHint =
    /registered in (england|scotland|wales|northern ireland|ireland)|company (no|number|reg(istration)?( no)?)\.?\s*:?\s*[A-Z]{0,2}\d{6,8}|\b(ltd|limited|llp|plc)\b/i.test(
      allText,
    );

  return {
    website: home.url,
    companyHint,
    phone: phoneMatch ? phoneMatch[1].trim() : null,
    email,
    emailSource,
    specialties,
    summary: metaDescription(home.text),
    pages: pages.map((p) => p.url),
  };
}

function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, 120);
}

async function enrich(
  supabase: SupabaseClient,
  limit: number,
  deadline: number,
  report: FinderReport,
  searchBudget: number,
) {
  const { data, error } = await supabase
    .from("prospect_candidates")
    .select("*")
    .eq("status", "pending")
    .order("created_at")
    .limit(limit);
  if (error) throw new Error(error.message);
  const rows = [...(data ?? [])];
  // Spare room: give businesses whose website could not be guessed one more
  // try with a web search (attempts = 1 means only guessing was tried).
  if (rows.length < limit && process.env.BRAVE_SEARCH_API_KEY) {
    const { data: retry } = await supabase
      .from("prospect_candidates")
      .select("*")
      .eq("status", "no_website")
      .eq("attempts", 1)
      .neq("source", "web")
      .order("created_at")
      .limit(limit - rows.length);
    rows.push(...(retry ?? []));
  }
  const suppressed = await loadSuppressions(supabase);
  const queueRows = rows as (Candidate & { id: string; attempts: number })[];

  const worker = async () => {
    while (queueRows.length && Date.now() < deadline) {
      const candidate = queueRows.shift()!;
      report.checked++;
      let status = "no_website";
      let website: string | null = null;
      try {
        const takeSearch = () => {
          if (report.searches >= searchBudget) return false;
          report.searches++;
          return true;
        };
        const site =
          candidate.source === "web" ? await readSiteByUrl(candidate.source_url) : await readWebsite(candidate, takeSearch);
        if (typeof site === "string") status = site;
        else {
          website = site.website;
          status = site.email ? "added" : "no_email";
          if (site.email) {
            const prospect = rowToProspect({
              country_code: candidate.country_code,
              business_name: "name" in site && typeof site.name === "string" ? cleanName(site.name) : candidate.business_name,
              legal_form: candidate.source === "web" && site.companyHint ? "company" : candidate.legal_form,
              company_number: candidate.company_number ?? "",
              licence_ref: candidate.licence_ref ?? "",
              city: candidate.city ?? "",
              region: candidate.region ?? "",
              website: site.website,
              business_email: site.email,
              email_source_url: site.emailSource ?? "",
              phone: "",
              specialties: site.specialties.join(";"),
              summary: site.summary ?? "",
              sources: [candidate.source_url, ...site.pages].join(" "),
            });
            if ("error" in prospect) status = "no_email";
            else if (
              suppressed.has(prospect.business_email ?? "") ||
              (prospect.website_domain && suppressed.has(prospect.website_domain))
            ) {
              status = "blocked";
            } else {
              const { error: insertError } = await supabase.from("prospects").insert(prospect);
              // A duplicate (same email or website) is fine: it is already a draft.
              if (insertError && insertError.code !== "23505") throw new Error(insertError.message);
              if (!insertError) report.added++;
            }
          }
        }
      } catch (err) {
        report.notes.push(`${candidate.business_name}: ${err instanceof Error ? err.message : "failed"}`);
        status = candidate.attempts >= 2 ? "no_website" : "pending";
      }
      await supabase
        .from("prospect_candidates")
        .update({ status, website, attempts: candidate.attempts + 1, checked_at: new Date().toISOString() })
        .eq("id", candidate.id);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
}

/** One run of the finder. Keeps inside the time budget so it fits a serverless function. */
export async function runFinder(
  supabase: SupabaseClient,
  options: { casaPages?: number; enrichLimit?: number; budgetMs?: number; searches?: number } = {},
): Promise<FinderReport> {
  const deadline = Date.now() + (options.budgetMs ?? 50_000);
  const report: FinderReport = { discovered: 0, checked: 0, added: 0, searches: 0, notes: [] };
  const searches = options.searches ?? SEARCHES_PER_RUN;
  report.discovered += await discoverCasa(supabase, options.casaPages ?? 2, report.notes);
  report.discovered += await discoverCompaniesHouse(supabase, report.notes);
  report.discovered += await discoverAbn(supabase, report.notes);
  report.discovered += await discoverCro(supabase, report.notes);
  // About half the search allowance finds new businesses abroad; the rest
  // looks up websites that could not be guessed.
  report.discovered += await discoverWeb(supabase, Math.ceil(searches / 2), report);
  await enrich(supabase, options.enrichLimit ?? 30, deadline, report, searches);
  return report;
}
