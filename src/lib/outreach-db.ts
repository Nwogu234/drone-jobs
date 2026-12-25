import { selectAll } from "@/lib/select-all";
import type { SupabaseClient } from "@supabase/supabase-js";
import { blockInInstantly } from "@/lib/instantly";
import { getServiceClient } from "@/lib/supabase";
import { prospectLinkKey, verifyProspectToken, type Prospect } from "@/lib/outreach";

/** Server only. Looks up the prospect behind a private claim link. */
export async function prospectFromToken(token: unknown): Promise<Prospect | null> {
  const key = prospectLinkKey(token);
  const id = key ? null : verifyProspectToken(token);
  if (!key && !id) return null;
  const query = getServiceClient().from("prospects").select("*");
  const { data, error } = await (key ? query.eq("link_key", key) : query.eq("id", id!)).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Prospect | null) ?? null;
}

/** Adds the prospect's email and website domain to the do-not-contact list. */
export async function suppressProspect(
  supabase: SupabaseClient,
  prospect: Pick<Prospect, "business_email" | "website_domain" | "lead_ids">,
  reason: "unsubscribed" | "removed" | "bounced" | "manual" | "expired",
): Promise<void> {
  const rows: { value: string; kind: string; reason: string }[] = [];
  if (prospect.business_email) rows.push({ value: prospect.business_email.toLowerCase(), kind: "email", reason });
  if (prospect.website_domain) rows.push({ value: prospect.website_domain.toLowerCase(), kind: "domain", reason });
  // A post often has no email or website, so its lead id is what stops us making the draft again.
  for (const lead of prospect.lead_ids ?? []) rows.push({ value: `lead:${lead.toLowerCase()}`, kind: "lead", reason });
  if (rows.length === 0) return;
  const { error } = await supabase
    .from("outreach_suppressions")
    .upsert(rows, { onConflict: "value", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  await blockInInstantly(prospect.business_email);
}

/** Deletes a draft profile and everything in it, keeping only the suppression entry. */
export async function deleteProspect(supabase: SupabaseClient, prospect: Prospect): Promise<void> {
  await suppressProspect(supabase, prospect, "removed");
  const { error } = await supabase.from("prospects").delete().eq("id", prospect.id).neq("status", "claimed");
  if (error) throw new Error(error.message);
  await forgetJobRescueContact(supabase, prospect.id);
}

/** Removes the contact details kept on job invitations for a deleted draft. */
async function forgetJobRescueContact(supabase: SupabaseClient, prospectId: string): Promise<void> {
  const { error } = await supabase.from("job_rescues").update({ email: null, phone: null }).eq("prospect_id", prospectId);
  if (error && !/job_rescues/.test(error.message)) console.error(`[outreach] could not clear job rescue contact: ${error.message}`);
}

export async function loadSuppressions(supabase: SupabaseClient): Promise<Set<string>> {
  const rows = await selectAll<{ value: string }>((from, to) =>
    supabase.from("outreach_suppressions").select("value").order("value").range(from, to),
  );
  return new Set(rows.map((row) => row.value.toLowerCase()));
}

/** Unclaimed drafts are deleted this many days after the first email. */
export const DRAFT_RETENTION_DAYS = 30;

/**
 * Deletes drafts that were emailed but not claimed within the retention
 * window, and drafts never emailed after 90 days. Keeps a do-not-contact entry
 * so they are not imported and emailed again.
 */
export async function purgeStaleProspects(supabase: SupabaseClient): Promise<number> {
  const day = 24 * 60 * 60 * 1000;
  const emailedBefore = new Date(Date.now() - DRAFT_RETENTION_DAYS * day).toISOString();
  const createdBefore = new Date(Date.now() - 90 * day).toISOString();
  const [emailed, never] = await Promise.all([
    supabase.from("prospects").select("*").eq("status", "emailed").lt("emailed_at", emailedBefore).limit(500),
    supabase.from("prospects").select("*").eq("status", "ready").lt("created_at", createdBefore).limit(500),
  ]);
  const stale = [...(emailed.data ?? []), ...(never.data ?? [])] as Prospect[];
  for (const prospect of stale) {
    await suppressProspect(supabase, prospect, "expired");
    await supabase.from("prospects").delete().eq("id", prospect.id).neq("status", "claimed");
    await forgetJobRescueContact(supabase, prospect.id);
  }
  // Hand-contact rows (outside our email countries) have no draft to delete,
  // so their contact details are cleared after 90 days (F25).
  const { error: manualError } = await supabase
    .from("job_rescues")
    .update({ email: null, phone: null })
    .is("prospect_id", null)
    .lt("created_at", createdBefore)
    .or("email.not.is.null,phone.not.is.null");
  if (manualError) console.error(`[outreach] could not clear old hand-contact rows: ${manualError.message}`);
  return stale.length;
}

export { selectAll };

/** Where the site keeps the id of the US claim campaign it created in Instantly. */
export const US_CAMPAIGN_KEY = "instantly_us_campaign_id";

/** The US claim campaign: INSTANTLY_US_CAMPAIGN_ID if set, otherwise the one the autopilot created. */
export async function usCampaignId(supabase: SupabaseClient): Promise<string | null> {
  if (process.env.INSTANTLY_US_CAMPAIGN_ID) return process.env.INSTANTLY_US_CAMPAIGN_ID;
  const { data } = await supabase.from("outreach_state").select("value").eq("key", US_CAMPAIGN_KEY).maybeSingle();
  return (data?.value as string | undefined) || null;
}

export type TestVersion = "a" | "b";
export type TestRegion = "us" | "other";

/** One pilot in the A/B test of the first email (src/lib/email-test.ts). */
export interface EmailTestRow {
  id: string;
  prospect_id: string | null;
  version: TestVersion;
  region: TestRegion;
  lead_id: string;
  sent_at: string | null;
  claimed_at: string | null;
}

const noTable = (code: string | undefined) => code === "42P01" || code === "PGRST205";

/** Everyone in the test, or null while its table does not exist. */
export async function loadEmailTest(supabase: SupabaseClient): Promise<EmailTestRow[] | null> {
  const rows: EmailTestRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("email_tests").select("*").order("id").range(from, from + 999);
    if (error) {
      if (noTable(error.code)) return null;
      throw new Error(error.message);
    }
    rows.push(...(data as EmailTestRow[]));
    if (data.length < 1000) return rows;
  }
}

/** The test row of one pilot, or null. */
export async function emailTestOf(supabase: SupabaseClient, prospectId: string): Promise<EmailTestRow | null> {
  const { data } = await supabase.from("email_tests").select("*").eq("prospect_id", prospectId).maybeSingle();
  return (data as EmailTestRow | null) ?? null;
}

/**
 * The owner's switch for emails about found jobs near a pilot (src/lib/job-calls.ts).
 *   area  says only that work exists in the area, until the poster says yes
 *   job   says what the job is straight away, never who posted it
 * This is for pilots with only a draft. Signed-up pilots always hear what the job is.
 */
export interface JobCallSetting {
  mode: "off" | "on";
  detail: "area" | "job";
  /** The Instantly campaign the site created for pilots without a profile. */
  campaignId: string | null;
}

const JOB_CALL_KEY = "job_calls";

export async function getJobCalls(supabase: SupabaseClient): Promise<JobCallSetting> {
  const { data, error } = await supabase.from("outreach_state").select("value").eq("key", JOB_CALL_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  const saved = JSON.parse((data?.value as string | undefined) ?? "{}") as Partial<JobCallSetting>;
  return {
    mode: saved.mode === "on" ? "on" : "off",
    detail: saved.detail === "job" ? "job" : "area",
    campaignId: saved.campaignId ?? null,
  };
}

export async function setJobCalls(supabase: SupabaseClient, setting: JobCallSetting): Promise<void> {
  const { error } = await supabase
    .from("outreach_state")
    .upsert({ key: JOB_CALL_KEY, value: JSON.stringify(setting) }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}
