/**
 * Optional link to Instantly (instantly.ai), the cold email tool that sends
 * the claim emails from the separate outreach domain. Resend is NOT used for
 * cold email: its rules ban it, and it would put the site's own emails at risk.
 *
 * Env vars: INSTANTLY_API_KEY, INSTANTLY_CAMPAIGN_ID. Without them the admin
 * page offers a CSV download to import into Instantly by hand.
 */

const API = "https://api.instantly.ai/api/v2";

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

interface InstantlyCampaign {
  id: string;
  name?: string;
  status?: number;
  daily_limit?: number;
  email_list?: string[];
  campaign_schedule?: { start_date?: string | null; end_date?: string | null; schedules?: unknown[] };
  sequences?: { steps?: { variants?: { subject?: string; body?: string }[] }[] }[];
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
export async function prepareCampaign(id: string, options: { address: string; dailyLimit: number; startDate?: string }) {
  if (!options.address.trim()) throw new Error("No postal address set in src/config/legal.ts");
  const campaign = await request<InstantlyCampaign>("GET", `/campaigns/${id}`);
  const needsAddress = JSON.stringify(campaign.sequences ?? []).includes(ADDRESS_PLACEHOLDER);
  const patch: Record<string, unknown> = {};
  if (needsAddress) patch.sequences = fillAddress(campaign.sequences, options.address);
  if (campaign.daily_limit !== options.dailyLimit) patch.daily_limit = options.dailyLimit;
  if (options.startDate && campaign.campaign_schedule?.start_date !== options.startDate) {
    patch.campaign_schedule = { ...(campaign.campaign_schedule ?? {}), start_date: options.startDate };
  }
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
