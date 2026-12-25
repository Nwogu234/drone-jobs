/**
 * Optional link to Instantly (instantly.ai), the cold email tool that sends
 * the claim emails from the separate outreach domain. Resend is NOT used for
 * cold email: its rules ban it, and it would put the site's own emails at risk.
 *
 * Env vars: INSTANTLY_API_KEY, INSTANTLY_CAMPAIGN_ID. Without them the admin
 * page offers a CSV download to import into Instantly by hand.
 */

/** INSTANTLY_API_URL lets the test copy point at a stand-in. Never set in production. */
const API = process.env.INSTANTLY_API_URL || "https://api.instantly.ai/api/v2";

export function isInstantlyConfigured(): boolean {
  return Boolean(process.env.INSTANTLY_API_KEY && process.env.INSTANTLY_CAMPAIGN_ID);
}

async function call(path: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.INSTANTLY_API_KEY;
  if (!key) return { ok: false, error: "INSTANTLY_API_KEY is not set" };
  try {
    const response = await fetch(`${API}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return { ok: false, error: `Instantly ${response.status}: ${detail.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Instantly request failed" };
  }
}

export interface OutreachLead {
  email: string;
  companyName: string;
  website: string | null;
  variables: Record<string, string>;
}

export function isRescueCampaignConfigured(): boolean {
  return Boolean(process.env.INSTANTLY_API_KEY && process.env.INSTANTLY_RESCUE_CAMPAIGN_ID);
}

export function addLeadToCampaign(lead: OutreachLead, campaign = process.env.INSTANTLY_CAMPAIGN_ID, skipIfInWorkspace = true) {
  return call("/leads", {
    campaign,
    email: lead.email,
    company_name: lead.companyName,
    website: lead.website ?? undefined,
    custom_variables: lead.variables,
    skip_if_in_workspace: skipIfInWorkspace,
  });
}

/**
 * Stops any further emails to this address (claimed, unsubscribed or deleted).
 * Tries twice; if Instantly still refuses, the address waits in
 * instantly_block_queue and the daily job keeps trying until it works (F20).
 */
export async function blockInInstantly(email: string | null): Promise<boolean> {
  if (!email || !process.env.INSTANTLY_API_KEY) return true;
  const value = email.toLowerCase();
  let result = await call("/block-lists-entries", { bl_value: value });
  if (!result.ok) result = await call("/block-lists-entries", { bl_value: value });
  if (result.ok) return true;
  console.error(`[instantly] could not block ${value}, queued for retry: ${result.error}`);
  try {
    const { getServiceClient } = await import("@/lib/supabase");
    const { error } = await getServiceClient()
      .from("instantly_block_queue")
      .upsert({ email: value, last_error: (result.error ?? "").slice(0, 500) }, { onConflict: "email" });
    if (error) console.error(`[instantly] could not queue block: ${error.message}`);
  } catch (queueError) {
    console.error("[instantly] could not queue block", queueError);
  }
  return false;
}

/** Retries blocks Instantly refused earlier. Called by the daily prospects job. */
export async function retryInstantlyBlocks(): Promise<{ done: number; waiting: number }> {
  if (!process.env.INSTANTLY_API_KEY) return { done: 0, waiting: 0 };
  const { getServiceClient } = await import("@/lib/supabase");
  const supabase = getServiceClient();
  const { data, error } = await supabase.from("instantly_block_queue").select("email, attempts").limit(500);
  if (error) return { done: 0, waiting: 0 };
  let done = 0;
  for (const row of data ?? []) {
    const result = await call("/block-lists-entries", { bl_value: row.email as string });
    if (result.ok) {
      await supabase.from("instantly_block_queue").delete().eq("email", row.email);
      done += 1;
    } else {
      await supabase
        .from("instantly_block_queue")
        .update({ attempts: ((row.attempts as number) ?? 1) + 1, last_error: (result.error ?? "").slice(0, 500) })
        .eq("email", row.email);
    }
  }
  return { done, waiting: (data ?? []).length - done };
}

// -----------------------------------------------------------------------------
// Campaign control: status, start and pause, using the key the site holds.
// -----------------------------------------------------------------------------

/** The footer placeholder left in the campaign until a real postal address is known. */
export const ADDRESS_PLACEHOLDER = "[POSTAL ADDRESS - add before launch]";

export type CampaignState = "draft" | "active" | "paused" | "completed" | "unknown";

export interface InstantlyCampaign {
  id: string;
  name?: string;
  status?: number;
  daily_limit?: number;
  prioritize_new_leads?: boolean | null;
  email_list?: string[];
  campaign_schedule?: { start_date?: string | null; end_date?: string | null; schedules?: unknown[] };
  sequences?: { steps?: { delay?: number; variants?: { subject?: string; body?: string }[] }[] }[];
}

async function request<T>(method: "GET" | "PATCH" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
  const key = process.env.INSTANTLY_API_KEY;
  if (!key) throw new Error("INSTANTLY_API_KEY is not set");
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  const text = await response.text().catch(() => "");
  if (!response.ok) throw new Error(`Instantly ${response.status}: ${text.slice(0, 200)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

function stateOf(status: number | undefined): CampaignState {
  return status === 0 ? "draft" : status === 1 ? "active" : status === 2 ? "paused" : status === 3 ? "completed" : "unknown";
}

export interface CampaignSummary {
  state: CampaignState;
  name: string;
  dailyLimit: number | null;
  mailboxes: number;
  startDate: string | null;
  hasPlaceholder: boolean;
}

export async function claimCampaignSummary(): Promise<CampaignSummary | { error: string }> {
  const id = process.env.INSTANTLY_CAMPAIGN_ID;
  if (!id || !process.env.INSTANTLY_API_KEY) return { error: "Instantly is not connected" };
  try {
    const c = await request<InstantlyCampaign>("GET", `/campaigns/${id}`);
    return {
      state: stateOf(c.status),
      name: c.name ?? "Claim your profile",
      dailyLimit: c.daily_limit ?? null,
      mailboxes: c.email_list?.length ?? 0,
      startDate: c.campaign_schedule?.start_date ?? null,
      hasPlaceholder: JSON.stringify(c.sequences ?? []).includes(ADDRESS_PLACEHOLDER),
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Instantly request failed" };
  }
}

/** Puts the real postal address into every email of the sequence. */
export function fillAddress(sequences: InstantlyCampaign["sequences"], address: string): InstantlyCampaign["sequences"] {
  return (sequences ?? []).map((sequence) => ({
    ...sequence,
    steps: (sequence.steps ?? []).map((step) => ({
      ...step,
      variants: (step.variants ?? []).map((variant) => ({
        ...variant,
        body: (variant.body ?? "").split(ADDRESS_PLACEHOLDER).join(address),
      })),
    })),
  }));
}

export async function getCampaign(id: string): Promise<InstantlyCampaign & { state: CampaignState }> {
  const campaign = await request<InstantlyCampaign>("GET", `/campaigns/${id}`);
  return { ...campaign, state: stateOf(campaign.status) };
}

/**
 * Fills in the footer postal address and sets the daily cap (and, if given,
 * the first sending day). Checks the address saved before returning.
 */
export async function prepareCampaign(
  id: string,
  options: { address: string; dailyLimit: number; startDate?: string; newLeadsFirst?: boolean },
) {
  if (!options.address.trim()) throw new Error("No postal address set in src/config/legal.ts");
  const campaign = await request<InstantlyCampaign>("GET", `/campaigns/${id}`);
  const needsAddress = JSON.stringify(campaign.sequences ?? []).includes(ADDRESS_PLACEHOLDER);
  const patch: Record<string, unknown> = {};
  if (needsAddress) patch.sequences = fillAddress(campaign.sequences, options.address);
  if (campaign.daily_limit !== options.dailyLimit) patch.daily_limit = options.dailyLimit;
  if (options.startDate && campaign.campaign_schedule?.start_date !== options.startDate) {
    patch.campaign_schedule = { ...(campaign.campaign_schedule ?? {}), start_date: options.startDate };
  }
  if (options.newLeadsFirst && !campaign.prioritize_new_leads) patch.prioritize_new_leads = true;
  if (Object.keys(patch).length) await request("PATCH", `/campaigns/${id}`, patch);
  if (needsAddress) {
    const check = await request<InstantlyCampaign>("GET", `/campaigns/${id}`);
    if (JSON.stringify(check.sequences ?? []).includes(ADDRESS_PLACEHOLDER)) {
      throw new Error("The footer address did not save in Instantly");
    }
  }
  return { mailboxes: campaign.email_list?.length ?? 0, filledAddress: needsAddress, state: stateOf(campaign.status) };
}

export async function activateCampaign(id: string) {
  await request("POST", `/campaigns/${id}/activate`);
}

export async function pauseCampaign(id: string) {
  await request("POST", `/campaigns/${id}/pause`);
}

/** Addresses in a campaign that have not been sent their first email yet. */
export async function waitingEmails(id: string): Promise<string[]> {
  const emails: string[] = [];
  let after: string | undefined;
  for (let page = 0; page < 20; page++) {
    const found = await request<{ items?: { email?: string }[]; next_starting_after?: string }>("POST", "/leads/list", {
      campaign: id,
      filter: "FILTER_VAL_NOT_CONTACTED",
      limit: 100,
      ...(after ? { starting_after: after } : {}),
    });
    const items = found.items ?? [];
    for (const lead of items) if (lead.email) emails.push(lead.email.toLowerCase());
    if (items.length < 100 || !found.next_starting_after) break;
    after = found.next_starting_after;
  }
  return emails;
}

export interface CampaignStats {
  sent: number;
  bounced: number;
  unsubscribed: number;
  replies: number;
}

export async function campaignStats(id: string): Promise<CampaignStats> {
  const data = await request<Record<string, number>[] | Record<string, number>>("GET", `/campaigns/analytics?id=${id}`);
  const row = (Array.isArray(data) ? data[0] : data) ?? {};
  return {
    sent: Number(row.emails_sent_count ?? 0),
    bounced: Number(row.bounced_count ?? 0),
    unsubscribed: Number(row.unsubscribed_count ?? 0),
    replies: Number(row.reply_count ?? 0),
  };
}

/**
 * Takes an address out of Instantly: out of one campaign when `campaign` is
 * given, otherwise out of every campaign (used for poor matches). Returns how many were removed.
 */
export async function removeLeadEverywhere(email: string, campaign?: string): Promise<number> {
  const found = await request<{ items?: { id: string; email?: string }[] }>("POST", "/leads/list", {
    search: email,
    limit: 20,
    ...(campaign ? { campaign } : {}),
  });
  let removed = 0;
  for (const lead of found.items ?? []) {
    if ((lead.email ?? "").toLowerCase() !== email.toLowerCase()) continue;
    await request("DELETE", `/leads/${lead.id}`);
    removed += 1;
  }
  return removed;
}

// -----------------------------------------------------------------------------
// United States: a separate claim campaign, sent in US working hours, whose
// emails say plainly that they are an advertisement (CAN-SPAM, 15 U.S.C. 7704).
// The site creates it itself from the claim campaign the first time it needs it.
// -----------------------------------------------------------------------------

/** Line added to every US email (and to job rescue emails, which can reach US businesses). */
export const AD_DISCLOSURE =
  "This email is an advertisement: an invitation to list your drone business on Hire a Drone.";

/** Instantly only accepts its own list of time zones; America/Chicago (US Central) is one of them. */
export const US_TIMEZONE = "America/Chicago";
export const US_SEND_HOURS = { from: "08:00", to: "17:00" };
export const US_CAMPAIGN_NAME = "Claim your profile (US)";

function addLine(body: string, line: string): string {
  if (body.includes(line)) return body;
  return /<(p|div|br)\b/i.test(body) ? `${body}<p>${line}</p>` : `${body}\n\n${line}`;
}

/** Adds the advertisement line to every email of a sequence (once). */
export function withDisclosure(sequences: InstantlyCampaign["sequences"]): InstantlyCampaign["sequences"] {
  return (sequences ?? []).map((sequence) => ({
    ...sequence,
    steps: (sequence.steps ?? []).map((step) => ({
      ...step,
      variants: (step.variants ?? []).map((variant) => ({ ...variant, body: addLine(variant.body ?? "", AD_DISCLOSURE) })),
    })),
  }));
}

export function hasDisclosure(sequences: InstantlyCampaign["sequences"]): boolean {
  const variants = (sequences ?? []).flatMap((s) => (s.steps ?? []).flatMap((st) => st.variants ?? []));
  return variants.length > 0 && variants.every((v) => (v.body ?? "").includes(AD_DISCLOSURE));
}

type Schedule = { name?: string; timing?: { from: string; to: string }; days?: Record<string, boolean>; timezone?: string };

/** The source campaign's sending days, moved to US Central working hours. */
export function usSchedule(source: InstantlyCampaign["campaign_schedule"]) {
  const first = (source?.schedules?.[0] ?? {}) as Schedule;
  const days = first.days && Object.keys(first.days).length ? first.days : { "1": true, "2": true, "3": true, "4": true, "5": true };
  return {
    schedules: [{ name: "US working hours", timing: US_SEND_HOURS, days, timezone: US_TIMEZONE }],
  };
}

/** Settings copied from the claim campaign so the US one behaves the same. */
const COPIED_SETTINGS = [
  "email_list",
  "stop_on_reply",
  "stop_on_auto_reply",
  "link_tracking",
  "open_tracking",
  "text_only",
  "email_gap",
  "random_wait_max",
  "prioritize_new_leads",
  "insert_unsubscribe_header",
  "daily_max_leads",
] as const;

/**
 * Builds the body that creates the US campaign from the claim campaign:
 * same emails plus the advertisement line, same mailboxes, US hours.
 * Starts as a draft; the autopilot switches it on.
 */
export function usCampaignBody(source: InstantlyCampaign & Record<string, unknown>, address: string, dailyLimit: number) {
  const body: Record<string, unknown> = {
    name: US_CAMPAIGN_NAME,
    sequences: withDisclosure(fillAddress(source.sequences, address)),
    campaign_schedule: usSchedule(source.campaign_schedule),
    daily_limit: dailyLimit,
  };
  for (const key of COPIED_SETTINGS) if (source[key] !== undefined) body[key] = source[key];
  return body;
}

export async function createUsCampaign(sourceId: string, address: string, dailyLimit: number): Promise<string> {
  const source = await request<InstantlyCampaign & Record<string, unknown>>("GET", `/campaigns/${sourceId}`);
  const created = await request<{ id?: string }>("POST", "/campaigns", usCampaignBody(source, address, dailyLimit));
  if (!created.id) throw new Error("Instantly did not return the new campaign's id");
  const check = await request<InstantlyCampaign>("GET", `/campaigns/${created.id}`);
  if (!hasDisclosure(check.sequences)) throw new Error("The advertisement line did not save in the US campaign");
  return created.id;
}

/** Makes sure every email in a campaign carries the advertisement line. Returns true if it had to add it. */
export async function ensureDisclosure(id: string): Promise<boolean> {
  const campaign = await request<InstantlyCampaign>("GET", `/campaigns/${id}`);
  if (hasDisclosure(campaign.sequences)) return false;
  await request("PATCH", `/campaigns/${id}`, { sequences: withDisclosure(campaign.sequences) });
  const check = await request<InstantlyCampaign>("GET", `/campaigns/${id}`);
  if (!hasDisclosure(check.sequences)) throw new Error("The advertisement line did not save");
  return true;
}

// -----------------------------------------------------------------------------
// Jobs near you: one email to pilots who have a draft but no profile yet.
// Its own campaign, because the job rescue emails speak of a client who asked us.
// -----------------------------------------------------------------------------

export const JOB_CALL_CAMPAIGN_NAME = "Drone jobs near you";
export const JOB_CALL_SUBJECT = "Drone work around {{job_area}}";

/** The email, with Instantly's merge fields. {{job_call}} is written by src/lib/job-calls.ts. */
export function jobCallBody(address: string): string {
  return [
    "Hi,",
    "",
    "{{job_call}}",
    "",
    "Would you take work like this? If so, just reply with how far you would travel and your usual price for half a day, and we will come back to you if they want to go ahead.",
    "",
    "You can also claim your free profile, so clients can see you: {{claim_url}}",
    "--",
    "Clemence, Hire a Drone (hireadrone.co)",
    address,
    AD_DISCLOSURE,
    "Don't want these emails? Unsubscribe in one click: {{unsubscribe_url}}",
  ]
    .map((line) => `<div>${line || "<br />"}</div>`)
    .join("");
}

/** Creates it from the claim campaign's mailboxes and settings. Starts as a draft. */
export async function createJobCallCampaign(sourceId: string, address: string, dailyLimit: number): Promise<string> {
  const source = await request<InstantlyCampaign & Record<string, unknown>>("GET", `/campaigns/${sourceId}`);
  const schedule = (source.campaign_schedule?.schedules?.[0] ?? {}) as Schedule;
  const body: Record<string, unknown> = {
    name: JOB_CALL_CAMPAIGN_NAME,
    sequences: [{ steps: [{ type: "email", delay: 0, variants: [{ subject: JOB_CALL_SUBJECT, body: jobCallBody(address) }] }] }],
    campaign_schedule: { schedules: [schedule] },
    daily_limit: dailyLimit,
  };
  for (const key of COPIED_SETTINGS) if (source[key] !== undefined) body[key] = source[key];
  const created = await request<{ id?: string }>("POST", "/campaigns", body);
  if (!created.id) throw new Error("Instantly did not return the new campaign's id");
  return created.id;
}

/** Throws unless the campaign in Instantly still has the address, the advertisement line and the opt-out link. */
export async function checkJobCallCampaign(id: string, address: string): Promise<CampaignState> {
  const campaign = await getCampaign(id);
  const variants = (campaign.sequences ?? []).flatMap((s) => (s.steps ?? []).flatMap((step) => step.variants ?? []));
  const complete = (body = "") => [address, AD_DISCLOSURE, "{{unsubscribe_url}}"].every((part) => body.includes(part));
  if (!variants.length || !variants.every((v) => complete(v.body))) {
    throw new Error("The job email in Instantly is missing the address, the advertisement line or the unsubscribe link");
  }
  return campaign.state;
}

// -----------------------------------------------------------------------------
// A/B test of the first email to pilots (src/lib/email-test.ts)
// -----------------------------------------------------------------------------

/** Version B: the job first. Wording approved by the owner on 25 Dec 2026. */
export const JOB_FIRST_EMAILS: { subject: string; lines: string[] }[] = [
  {
    subject: "Someone in {{job_area}} is looking for a drone pilot",
    lines: [
      "Hi,",
      "",
      "In the last two weeks someone in {{job_area}} posted publicly that they need a drone pilot. We look for requests like this every day, and {{company_name}} is close enough to take it.",
      "",
      "They are not our client yet and may have found someone already, so I can't promise you the work.",
      "",
      "To see {{job_shows}}, claim your free profile. I've already filled in most of it from your website: {{claim_url}}",
      "",
      "You'll then hear from us when we find more requests near you. You pay no commission until {{commission_free_until}}.",
      "",
      "Not for you? The same page has a delete button and we remove everything.",
    ],
  },
  {
    subject: "",
    lines: [
      "Hi, a quick follow-up about the drone request in {{job_area}}. It may be filled by now, but pilots with a claimed profile hear from us when we find more near them. Yours is still here: {{claim_url}}",
    ],
  },
  {
    subject: "Deleting your draft profile",
    lines: [
      "Hi, last note from me. If {{company_name}} doesn't claim its draft, we delete it in a couple of weeks and won't email again. Claim it here if you'd like to hear about drone requests near you: {{claim_url}}",
    ],
  },
];

/** Version A is the claim campaign as it is. B keeps its days, footer and settings and changes only the words. */
export function testSequences(source: InstantlyCampaign["sequences"], address: string, version: "a" | "b"): InstantlyCampaign["sequences"] {
  const filled = fillAddress(source, address);
  if (version === "a") return filled;
  const advert = hasDisclosure(filled);
  return (filled ?? []).map((sequence) => {
    if ((sequence.steps ?? []).length !== JOB_FIRST_EMAILS.length) throw new Error("The claim campaign no longer has 3 emails, so the A/B test cannot copy it");
    return {
      ...sequence,
      steps: (sequence.steps ?? []).map((step, i) => {
        const lines = [
          ...JOB_FIRST_EMAILS[i].lines,
          "--",
          "Clemence, Hire a Drone (hireadrone.co)",
          address,
          ...(advert ? [AD_DISCLOSURE] : []),
          "Don't want these emails? Unsubscribe in one click: {{unsubscribe_url}}",
        ];
        return { ...step, variants: [{ subject: JOB_FIRST_EMAILS[i].subject, body: lines.map((l) => `<div>${l || "<br />"}</div>`).join("") }] };
      }),
    };
  });
}

/** One side of the test, copied from the claim campaign of its region. Starts as a draft. */
export async function createTestCampaign(sourceId: string, address: string, dailyLimit: number, version: "a" | "b", region: "us" | "other"): Promise<string> {
  const source = await request<InstantlyCampaign & Record<string, unknown>>("GET", `/campaigns/${sourceId}`);
  const body: Record<string, unknown> = {
    name: `A/B test ${version.toUpperCase()}: ${version === "a" ? "claim your profile" : "jobs first"}${region === "us" ? " (US)" : ""}`,
    sequences: testSequences(source.sequences, address, version),
    campaign_schedule: { schedules: source.campaign_schedule?.schedules ?? [] },
    daily_limit: dailyLimit,
  };
  for (const key of COPIED_SETTINGS) if (source[key] !== undefined) body[key] = source[key];
  const created = await request<{ id?: string }>("POST", "/campaigns", body);
  if (!created.id) throw new Error("Instantly did not return the new campaign's id");
  const saved = await request<InstantlyCampaign>("GET", `/campaigns/${created.id}`);
  const bodies = (saved.sequences ?? []).flatMap((s) => (s.steps ?? []).flatMap((step) => (step.variants ?? []).map((v) => v.body ?? "")));
  if (bodies.length < 3 || !bodies.every((b) => b.includes(address) && b.includes("{{unsubscribe_url}}"))) {
    throw new Error("The A/B test emails did not save with the address and the unsubscribe link");
  }
  return created.id;
}

// -----------------------------------------------------------------------------
// Replies
// -----------------------------------------------------------------------------

export interface InstantlyReply {
  id: string;
  timestamp_email?: string;
  timestamp_created: string;
  subject?: string;
  body?: { text?: string; html?: string };
  content_preview?: string;
  from_address_email?: string;
  from_address_json?: { name?: string; address?: string }[];
  lead?: string;
  eaccount?: string;
  is_auto_reply?: number;
  i_status?: number;
}

/** Emails received since a moment, newest first (Instantly allows 20 calls a minute). */
export async function receivedEmails(since: Date): Promise<InstantlyReply[]> {
  const query = new URLSearchParams({ email_type: "received", limit: "100", min_timestamp_created: since.toISOString() });
  return (await request<{ items?: InstantlyReply[] }>("GET", `/emails?${query}`)).items ?? [];
}
