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

/** Stops any further emails to this address (claimed, unsubscribed or deleted). */
export async function blockInInstantly(email: string | null): Promise<void> {
  if (!email || !process.env.INSTANTLY_API_KEY) return;
  const result = await call("/block-lists-entries", { bl_value: email.toLowerCase() });
  if (!result.ok) console.error(`[instantly] could not block ${email}: ${result.error}`);
}
