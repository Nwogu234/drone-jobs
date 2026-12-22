import { isTestName } from "@/config/test-data";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getMarket, isMarketCode } from "@/config/markets";
import { getService, urgencyLabel } from "@/config/services";
import { countryName } from "@/lib/brief-text";
import { addLeadToCampaign, ensureDisclosure, isRescueCampaignConfigured } from "@/lib/instantly";
import {
  FOUNDER_OFFER,
  claimUrl,
  commissionFreeUntil,
  domainOf,
  emailEligibility,
  rowToProspect,
  unsubscribeUrl,
  type Prospect,
} from "@/lib/outreach";
import { loadSuppressions } from "@/lib/outreach-db";
import {
  companiesHouseNear,
  croNear,
  fetchText,
  readSiteByUrl,
  readWebsite,
  type Candidate,
  type SiteRead,
} from "@/lib/prospect-finder";
import type { JobBrief } from "@/lib/types";

/**
 * Job rescue: a real job that no pilot covers is sent to drone businesses
 * near it, as an invitation to claim a (private) profile and quote on it.
 *
 * Order: our own drafts in that area, then public registers (Companies House
 * in the UK, CASA in Australia), then a web search (any country, needs
 * BRAVE_SEARCH_API_KEY). The same email rules as the claim campaign apply,
 * and at most MAX_EMAILS_PER_JOB businesses are emailed per job.
 */

export const MAX_EMAILS_PER_JOB = 10;
/** A business gets at most one job email in this many days. */
const PER_BUSINESS_GAP_DAYS = 7;

export type RescueStatus = "sent" | "waiting" | "blocked" | "no_email" | "manual" | "claimed";

export interface RescueRow {
  brief_id: string;
  prospect_id: string | null;
  business_name: string;
  website: string | null;
  email: string | null;
  phone: string | null;
  country_code: string;
  source: "draft" | "register" | "web";
  status: RescueStatus;
  reason: string | null;
  /** When the email was handed to the sending tool (never changes afterwards). */
  sent_at?: string;
}

export interface RescueReport {
  found: number;
  sent: number;
  waiting: number;
  notes: string[];
}

const POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}|[A-Z]\d[A-Z]\s?\d[A-Z]\d|\d{4,5})\b/gi;
const STREET = /\b(st|street|rd|road|ave|avenue|lane|ln|way|drive|dr|close|court|ct|place|pl|crescent|terrace|blvd|boulevard|highway|hwy|unit|suite|floor|building)\b\.?/i;
const COUNTRY_WORDS =
  /^(uk|u\.k\.|united kingdom|england|scotland|wales|northern ireland|gb|great britain|ireland|canada|australia|germany|deutschland|south africa|nigeria|uae|united arab emirates|usa|us)$/i;

const UNKNOWN_AREA = "your area";

/** The town or city of the job, e.g. "Leeds" from "12 High St, Leeds LS1 4AB, UK". */
export function jobArea(brief: Pick<JobBrief, "job_location_query">): string {
  const parts = brief.job_location_query
    .split(",")
    .map((p) =>
      p
        .replace(POSTCODE, "")
        .replace(/\s+/g, " ")
        .trim()
        // Trailing state code or district number: "Bondi NSW", "Dublin 2".
        .replace(/\s+([A-Z]{2,3}|\d{1,2})$/, ""),
    )
    .filter((p) => p.length > 3 && /[a-z]/i.test(p) && !COUNTRY_WORDS.test(p));
  // Never fall back to a street line or the raw address: a business that has
  // not claimed yet only gets the town.
  const place = parts.find((p) => !/^\d/.test(p) && !STREET.test(p));
  return (place || UNKNOWN_AREA).slice(0, 60);
}

const SKIP_HOSTS =
  /(facebook|instagram|linkedin|youtube|twitter|x\.com|tiktok|pinterest|yell|checkatrade|yelp|trustpilot|bark\.com|gumtree|google|wikipedia|tripadvisor|indeed|reddit|amazon|ebay|hireadrone|drone-jobs|ratedpeople|mybuilder|thomsonlocal|192\.com|freeindex|cylex|hotfrog|yellowpages|truelocal|airtasker|hipages|thumbtack|angi\.com|homeadvisor|bbb\.org|nextdoor|manta\.com|mapquest|gov\.|\.gov|caa\.co\.uk|casa\.gov)/i;

const BRAVE_COUNTRY: Record<string, string> = { uk: "GB", ca: "CA", au: "AU", ie: "IE", za: "ZA", de: "DE", ae: "AE", ng: "NG", us: "US" };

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
  const json = JSON.parse(result.text || "{}") as { web?: { results?: { url?: string }[] } };
  const origins = new Set<string>();
  for (const item of json.web?.results ?? []) {
    try {
      const url = new URL(item.url ?? "");
      if (!SKIP_HOSTS.test(url.hostname)) origins.add(url.origin + "/");
    } catch {
      // skip
    }
  }
  return Array.from(origins);
}

interface Found {
  name: string;
  source: RescueRow["source"];
  candidate?: Candidate;
  prospect?: Prospect;
  site?: SiteRead;
  /** Home page found by web search, read before deciding. */
  webUrl?: string;
}

/** Turns a found business into a draft profile (or the existing one). */
async function ensureProspect(
  supabase: SupabaseClient,
  brief: JobBrief,
  found: Found,
): Promise<Prospect | null> {
  if (found.prospect) return found.prospect;
  if (!found.site?.email || !isMarketCode(brief.country_code)) return null;
  const legal = found.candidate?.legal_form ?? (found.site.companyHint ? "company" : "unknown");
  const input = rowToProspect({
    country_code: brief.country_code,
    business_name: found.name,
    legal_form: legal,
    company_number: found.candidate?.company_number ?? "",
    licence_ref: found.candidate?.licence_ref ?? "",
    city: found.candidate?.city ?? jobArea(brief),
    region: found.candidate?.region ?? "",
    website: found.site.website,
    business_email: found.site.email,
    email_source_url: found.site.emailSource ?? "",
    phone: found.site.phone ?? "",
    specialties: found.site.specialties.join(";"),
    summary: found.site.summary ?? "",
    sources: [found.candidate?.source_url ?? "", ...found.site.pages].join(" "),
  });
  if ("error" in input) return null;
  const { data, error } = await supabase.from("prospects").insert(input).select("*").maybeSingle();
  if (!error && data) return data as Prospect;
  // Already a draft (same email or website): use that one.
  const { data: existing } = await supabase
    .from("prospects")
    .select("*")
    .or(`business_email.eq.${input.business_email},website_domain.eq.${input.website_domain ?? "-"}`)
    .limit(1)
    .maybeSingle();
  return (existing as Prospect | null) ?? null;
}

function jobVariables(brief: JobBrief, prospect: Prospect): Record<string, string> {
  const service = getService(brief.service_slug);
  const custom = (brief as JobBrief & { custom_title?: string | null }).custom_title;
  return {
    company_name: prospect.business_name,
    job_service: (custom || service?.name || brief.service_slug).toLowerCase(),
    job_area: jobArea(brief),
    job_country: countryName(brief.country_code),
    job_timing: urgencyLabel(brief.urgency).toLowerCase(),
    claim_url: claimUrl(prospect.id, brief.id),
    unsubscribe_url: unsubscribeUrl(prospect.id),
    founder_credits: String(FOUNDER_OFFER.founderCredits),
    commission_free_until: commissionFreeUntil(),
  };
}

/** True if this business was sent a job email since `since` (by sent time, so a late send is not missed). */
async function sentRecently(supabase: SupabaseClient, prospectId: string, since: string): Promise<boolean> {
  const bySentAt = await supabase
    .from("job_rescues")
    .select("id")
    .eq("prospect_id", prospectId)
    .in("status", ["sent", "claimed"])
    .gte("sent_at", since)
    .limit(1);
  if (!bySentAt.error) return Boolean(bySentAt.data?.length);
  // Before the sent_at column exists, fall back to when the row was made.
  const byCreated = await supabase
    .from("job_rescues")
    .select("id")
    .eq("prospect_id", prospectId)
    .in("status", ["sent", "claimed"])
    .gte("created_at", since)
    .limit(1);
  return Boolean(byCreated.data?.length);
}

export async function rescueJob(supabase: SupabaseClient, briefId: string, deadlineMs = 50_000): Promise<RescueReport> {
  const deadline = Date.now() + deadlineMs;
  const report: RescueReport = { found: 0, sent: 0, waiting: 0, notes: [] };
  const { data: briefRow, error } = await supabase.from("job_briefs").select("*").eq("id", briefId).maybeSingle();
  if (error || !briefRow) throw new Error(error?.message ?? "Job not found");
  const brief = briefRow as JobBrief;
  // Test jobs (outside testers) must never reach real businesses.
  if (isTestName(brief.client_name)) {
    report.notes.push("Test job: rescue skipped so no real business is contacted.");
    return report;
  }
  const area = jobArea(brief);
  if (area === UNKNOWN_AREA) {
    report.notes.push("Could not tell the town from the address, so no businesses were searched.");
    return report;
  }
  const market = getMarket(brief.country_code);

  const { data: earlier } = await supabase.from("job_rescues").select("business_name, status").eq("brief_id", brief.id);
  // Businesses still "waiting" (sending tool not ready, or a short cooldown) are tried again.
  const done = new Set(
    (earlier ?? [])
      .filter((r: { status: string }) => r.status !== "waiting")
      .map((r: { business_name: string }) => r.business_name.toLowerCase()),
  );
  // A claimed invitation was still an email sent: it keeps counting toward the cap (F24).
  let sentSoFar = (earlier ?? []).filter((r: { status: string }) => r.status === "sent" || r.status === "claimed").length;

  const found: Found[] = [];
  const seen = new Set<string>(done);
  const add = (item: Found) => {
    const key = item.name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    found.push(item);
  };

  // 1. Our own drafts near the job.
  if (market) {
    const { data } = await supabase
      .from("prospects")
      .select("*")
      .eq("country_code", market.code)
      .neq("status", "claimed")
      .eq("outreach_hold", false)
      .or(`city.ilike.%${area.replace(/[%,()]/g, "")}%,region.ilike.%${area.replace(/[%,()]/g, "")}%`)
      .limit(30);
    for (const prospect of (data ?? []) as Prospect[]) add({ name: prospect.business_name, source: "draft", prospect });
  }

  // 2. Public registers near the job.
  try {
    if (brief.country_code === "uk") {
      for (const candidate of await companiesHouseNear(area)) add({ name: candidate.business_name, source: "register", candidate });
    } else if (brief.country_code === "ie") {
      for (const candidate of await croNear(area)) add({ name: candidate.business_name, source: "register", candidate });
    } else if (brief.country_code === "au") {
      // CASA gives a town; ABN Lookup gives only a state, so match either.
      const safe = area.replace(/[%,()]/g, "");
      const { data } = await supabase
        .from("prospect_candidates")
        .select("*")
        .eq("country_code", "au")
        .or(`city.ilike.%${safe}%,region.ilike.${safe}`)
        .limit(30);
      for (const candidate of (data ?? []) as Candidate[]) add({ name: candidate.business_name, source: "register", candidate });
    }
  } catch (err) {
    report.notes.push(`Register search: ${err instanceof Error ? err.message : "failed"}`);
  }

  // 3. Web search, any country.
  if (!process.env.BRAVE_SEARCH_API_KEY) {
    report.notes.push("Web search skipped: BRAVE_SEARCH_API_KEY is not set.");
  } else {
    try {
      const queries = [`drone services ${area}`, `drone survey company ${area} ${countryName(brief.country_code)}`];
      const urls = new Set<string>();
      for (const q of queries) for (const u of await webSearch(q, brief.country_code)) urls.add(u);
      for (const url of Array.from(urls).slice(0, 20)) add({ name: domainOf(url) ?? url, source: "web", webUrl: url });
    } catch (err) {
      report.notes.push(`Web search: ${err instanceof Error ? err.message : "failed"}`);
    }
  }

  // 4. Read websites where needed, then decide and send.
  const suppressed = await loadSuppressions(supabase);
  const since = new Date(Date.now() - PER_BUSINESS_GAP_DAYS * 86_400_000).toISOString();
  const rows: RescueRow[] = [];
  const canSend = isRescueCampaignConfigured();
  let rescueHasDisclosure = false;

  for (const item of found) {
    if (Date.now() > deadline) {
      report.notes.push("Stopped early to stay inside the time limit. Run it again to continue.");
      break;
    }
    const webUrl = item.webUrl;
    if (!item.prospect && !item.site) {
      const read = webUrl ? await readSiteByUrl(webUrl) : item.candidate ? await readWebsite(item.candidate) : "no_website";
      if (typeof read === "string") {
        if (read === "not_drone" || item.source === "web") continue; // not a drone business: leave it out
        rows.push({ brief_id: brief.id, prospect_id: null, business_name: item.name, website: null, email: null, phone: null, country_code: brief.country_code, source: item.source, status: "no_email", reason: read === "blocked" ? "Website asks robots not to read it" : "No website found" });
        continue;
      }
      item.site = read;
      if ("name" in read && typeof read.name === "string") item.name = read.name;
    }

    const base = {
      brief_id: brief.id,
      business_name: item.name,
      website: item.prospect?.website ?? item.site?.website ?? null,
      phone: item.prospect?.phone ?? item.site?.phone ?? null,
      country_code: brief.country_code,
      source: item.source,
    };

    // Outside our countries: list it for a person to contact.
    if (!market) {
      rows.push({ ...base, prospect_id: null, email: item.site?.email ?? null, status: "manual", reason: "Outside our email countries: contact by hand" });
      continue;
    }

    // An opted-out or removed business is never turned back into a draft (F25).
    const siteEmail = item.site?.email?.toLowerCase();
    const siteDomain = item.site?.website ? domainOf(item.site.website) : null;
    if (!item.prospect && ((siteEmail && suppressed.has(siteEmail)) || (siteDomain && suppressed.has(siteDomain)))) {
      rows.push({ ...base, prospect_id: null, email: null, phone: null, website: null, status: "blocked", reason: "Opted out" });
      continue;
    }
    const prospect = await ensureProspect(supabase, brief, item);
    if (!prospect) {
      rows.push({ ...base, prospect_id: null, email: null, status: "no_email", reason: "No published business email" });
      continue;
    }
    // Job emails count toward the same 3-email limit per business as the profile emails.
    const eligibility = emailEligibility(prospect, suppressed);
    if (!eligibility.ok) {
      // Keep only a marker, never the contact details of a business that cannot be emailed (F25).
      rows.push({ ...base, prospect_id: prospect.id, email: null, phone: null, website: null, status: "blocked", reason: eligibility.reason });
      continue;
    }
    if (await sentRecently(supabase, prospect.id, since)) {
      // A cooldown is temporary: "waiting", so a later run tries this business again (F24).
      rows.push({ ...base, prospect_id: prospect.id, email: null, phone: null, status: "waiting", reason: `Already sent a job in the last ${PER_BUSINESS_GAP_DAYS} days` });
      continue;
    }
    if (sentSoFar >= MAX_EMAILS_PER_JOB) {
      rows.push({ ...base, prospect_id: prospect.id, email: null, phone: null, status: "blocked", reason: `Limit of ${MAX_EMAILS_PER_JOB} emails per job reached` });
      continue;
    }
    if (!canSend) {
      rows.push({ ...base, prospect_id: prospect.id, email: prospect.business_email, status: "waiting", reason: "Sending tool not set up yet" });
      report.waiting++;
      continue;
    }
    if (prospect.country_code === "us" && !rescueHasDisclosure) {
      // US law (CAN-SPAM) needs the email to say it is an advertisement.
      try {
        await ensureDisclosure(process.env.INSTANTLY_RESCUE_CAMPAIGN_ID!);
        rescueHasDisclosure = true;
      } catch (err) {
        rows.push({ ...base, prospect_id: prospect.id, email: prospect.business_email, status: "waiting", reason: `Advertisement line not added yet: ${err instanceof Error ? err.message : "error"}` });
        continue;
      }
    }
    const result = await addLeadToCampaign(
      { email: prospect.business_email!, companyName: prospect.business_name, website: prospect.website, variables: jobVariables(brief, prospect) },
      process.env.INSTANTLY_RESCUE_CAMPAIGN_ID,
      false,
    );
    if (result.ok) {
      sentSoFar++;
      report.sent++;
      // Counts as an email: starts the 30-day deletion clock and the 3-email limit.
      await supabase
        .from("prospects")
        .update({
          status: "emailed",
          emailed_at: prospect.emailed_at ?? new Date().toISOString(),
          email_count: prospect.email_count + 1,
        })
        .eq("id", prospect.id)
        .neq("status", "claimed");
      rows.push({ ...base, prospect_id: prospect.id, email: prospect.business_email, status: "sent", reason: null, sent_at: new Date().toISOString() });
    } else {
      rows.push({ ...base, prospect_id: prospect.id, email: prospect.business_email, status: "waiting", reason: result.error ?? "Sending failed" });
    }
  }

  report.found = rows.length;
  if (rows.length) {
    let { error: saveError } = await supabase.from("job_rescues").upsert(rows, { onConflict: "brief_id,business_name" });
    if (saveError && /sent_at/.test(saveError.message)) {
      // The sent_at column is added by the launch SQL; save without it until then.
      const withoutSentAt = rows.map(({ sent_at: _sentAt, ...rest }) => rest);
      ({ error: saveError } = await supabase.from("job_rescues").upsert(withoutSentAt, { onConflict: "brief_id,business_name" }));
    }
    if (saveError) report.notes.push(`Could not save results: ${saveError.message}`);
  }
  return report;
}

/** True when this prospect was invited to this job (so the job may be shown on its claim page). */
export async function wasInvitedToJob(supabase: SupabaseClient, prospectId: string, briefId: string): Promise<boolean> {
  const { data } = await supabase
    .from("job_rescues")
    .select("id")
    .eq("prospect_id", prospectId)
    .eq("brief_id", briefId)
    // Only an invitation that was actually sent counts: a blocked or waiting row never does (F23).
    .eq("status", "sent")
    .limit(1);
  return Boolean(data && data.length);
}

/**
 * Uses up a sent invitation when the business signs up from it. Returns false if
 * it was not a sent invitation, or someone already used it, so the job goes out once.
 */
export async function claimJobInvitation(
  supabase: SupabaseClient,
  prospectId: string,
  briefId: string,
  pilotId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("job_rescues")
    .update({ status: "claimed", claimed_pilot_id: pilotId })
    .eq("brief_id", briefId)
    .eq("prospect_id", prospectId)
    .eq("status", "sent")
    .select("id");
  if (error) throw new Error(error.message);
  return Boolean(data && data.length);
}
