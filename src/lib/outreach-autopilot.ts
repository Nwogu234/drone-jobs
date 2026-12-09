import type { SupabaseClient } from "@supabase/supabase-js";
import {
  OUTREACH_MAX_BOUNCE_RATE,
  OUTREACH_MAX_UNSUBSCRIBE_RATE,
  OUTREACH_MIN_SENT,
  OUTREACH_RAMP,
  OUTREACH_WARMUP_STARTED,
  RESCUE_DAILY_LIMIT,
  RESCUE_MAX_AGE_DAYS,
} from "@/config/agents";
import { LEGAL, operatorLine } from "@/config/legal";
import { SITE } from "@/config/site";
import { openFinding, type RunLog } from "@/lib/agents/store";
import { adminNotificationEmail, sendEmails } from "@/lib/email";
import {
  activateCampaign,
  addLeadToCampaign,
  campaignStats,
  getCampaign,
  pauseCampaign,
  prepareCampaign,
  removeLeadEverywhere,
} from "@/lib/instantly";
import { emailEligibility, poorMatchReason, type Prospect } from "@/lib/outreach";
import { loadSuppressions } from "@/lib/outreach-db";
import { leadVariables } from "@/lib/outreach-leads";
import { demandScore, lastDemandMap, loadGeoCache, pointFor, prospectIso, prospectPlace, rankByDemand } from "@/lib/demand";

/**
 * Outreach autopilot, run by the Worker AI every morning once the owner has
 * switched it on. It keeps the claim campaign (and the job rescue campaign)
 * going with no one pressing buttons:
 *
 *   1. Safety first: reads bounce and unsubscribe rates and pauses everything,
 *      opens an urgent finding and emails the admin if either is too high.
 *   2. Takes poor matches (wrong names, shops, marketplaces) out of Instantly.
 *   3. Keeps the footer postal address filled in and the daily cap on the
 *      warm-up ramp (10 a day per mailbox, rising to 30 from week 6).
 *   4. Adds the day's batch of new drafts that pass the legal check, those
 *      near places where jobs are appearing first (src/lib/demand.ts).
 *   5. Makes sure both campaigns are switched on.
 *
 * Every step is logged in the Worker AI's track record. The owner's Pause
 * button (or a safety pause) stops it until the owner switches it on again.
 */

export type AutopilotMode = "off" | "on" | "safety_paused";

export interface AutopilotSetting {
  mode: AutopilotMode;
  /** First day it may send (YYYY-MM-DD, UK date). */
  from: string | null;
  reason?: string;
}

const KEY = "outreach_autopilot";

export async function getAutopilot(supabase: SupabaseClient): Promise<AutopilotSetting> {
  const { data } = await supabase.from("outreach_state").select("value").eq("key", KEY).maybeSingle();
  try {
    const parsed = JSON.parse((data?.value as string | undefined) ?? "{}") as Partial<AutopilotSetting>;
    return { mode: parsed.mode ?? "off", from: parsed.from ?? null, reason: parsed.reason };
  } catch {
    return { mode: "off", from: null };
  }
}

export async function setAutopilot(supabase: SupabaseClient, setting: AutopilotSetting): Promise<void> {
  const { error } = await supabase
    .from("outreach_state")
    .upsert({ key: KEY, value: JSON.stringify(setting) }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

/** Emails a day per mailbox today, from the warm-up ramp. */
export function perMailboxToday(now = new Date()): number {
  const days = Math.floor((now.getTime() - Date.parse(`${OUTREACH_WARMUP_STARTED}T00:00:00Z`)) / 86_400_000);
  let per = OUTREACH_RAMP[0].perMailbox;
  for (const step of OUTREACH_RAMP) if (days >= step.fromDay) per = step.perMailbox;
  return per;
}

export function ukToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(now);
}

export function footerAddress(): string {
  return `${operatorLine(SITE.name)}. ${LEGAL.address}`;
}

/** Stops both campaigns now. Used by the owner's Pause button and the safety check. */
export async function pauseAllOutreach(): Promise<string[]> {
  const problems: string[] = [];
  for (const id of [process.env.INSTANTLY_CAMPAIGN_ID, process.env.INSTANTLY_RESCUE_CAMPAIGN_ID]) {
    if (!id) continue;
    try {
      await pauseCampaign(id);
    } catch (err) {
      problems.push(err instanceof Error ? err.message : "pause failed");
    }
  }
  return problems;
}

async function safetyPause(supabase: SupabaseClient, log: RunLog, setting: AutopilotSetting, reason: string) {
  const problems = await pauseAllOutreach();
  await setAutopilot(supabase, { ...setting, mode: "safety_paused", reason });
  await log.add("outreach", "failed", `Paused all cold email for safety: ${reason}${problems.length ? ` (pause problems: ${problems.join("; ")})` : ""}`);
  await openFinding(supabase, {
    key: "outreach:safety-pause",
    severity: "urgent",
    about: "business",
    title: "Cold email paused for safety",
    body: `${reason}. The Worker AI paused both Instantly campaigns so the sending domain stays healthy. Check the addresses and the domain health page, then switch the outreach autopilot back on from Admin > Outreach.`,
  });
  const alert = adminNotificationEmail("Cold email paused for safety", [
    reason,
    "Both Instantly campaigns are paused. Switch the outreach autopilot back on from Admin > Outreach once it is fixed.",
  ]);
  if (alert) await sendEmails([alert]).catch(() => undefined);
}

export async function runOutreachAutopilot(supabase: SupabaseClient, log: RunLog): Promise<void> {
  const claimId = process.env.INSTANTLY_CAMPAIGN_ID;
  const rescueId = process.env.INSTANTLY_RESCUE_CAMPAIGN_ID;
  if (!process.env.INSTANTLY_API_KEY || !claimId) {
    await log.add("outreach", "skipped", "Instantly is not connected (INSTANTLY_API_KEY / INSTANTLY_CAMPAIGN_ID).");
    return;
  }
  const setting = await getAutopilot(supabase);
  if (setting.mode === "off") {
    await log.add("outreach", "skipped", "Outreach autopilot is off. The owner switches it on in Admin > Outreach.");
    return;
  }
  if (setting.mode === "safety_paused") {
    await log.add("outreach", "skipped", `Outreach is paused for safety: ${setting.reason ?? "high bounce or unsubscribe rate"}.`);
    return;
  }
  const today = ukToday();
  if (setting.from && today < setting.from) {
    await log.add("outreach", "skipped", `Outreach autopilot is on and starts ${setting.from}.`);
    return;
  }

  // 1. Safety check on what has gone out so far.
  for (const [label, id] of [["Claim", claimId], ["Job rescue", rescueId]] as const) {
    if (!id) continue;
    const stats = await campaignStats(id);
    if (stats.sent < OUTREACH_MIN_SENT) continue;
    const bounce = stats.bounced / stats.sent;
    const unsub = stats.unsubscribed / stats.sent;
    if (bounce > OUTREACH_MAX_BOUNCE_RATE || unsub > OUTREACH_MAX_UNSUBSCRIBE_RATE) {
      await safetyPause(
        supabase,
        log,
        setting,
        `${label} campaign: ${stats.bounced} bounced and ${stats.unsubscribed} unsubscribed out of ${stats.sent} sent`,
      );
      return;
    }
    await log.add("outreach", "done", `${label} campaign so far: ${stats.sent} sent, ${stats.replies} replies, ${stats.bounced} bounced, ${stats.unsubscribed} unsubscribed.`);
  }

  // 2. Take poor matches out of Instantly (once each).
  const { data: emailedRows } = await supabase.from("prospects").select("*").eq("status", "emailed").limit(2000);
  const poor = ((emailedRows ?? []) as Prospect[]).filter(
    (p) => p.business_email && poorMatchReason(p) && !(p.notes ?? "").includes("[removed from Instantly]"),
  );
  for (const p of poor.slice(0, 25)) {
    try {
      const removed = await removeLeadEverywhere(p.business_email!);
      await supabase
        .from("prospects")
        .update({ notes: `${p.notes ? `${p.notes}\n` : ""}[removed from Instantly] ${poorMatchReason(p)}` })
        .eq("id", p.id);
      await log.add("outreach", "done", `Took ${p.business_name} out of Instantly (${removed} lead${removed === 1 ? "" : "s"}): ${poorMatchReason(p)}.`);
    } catch (err) {
      await log.add("outreach", "failed", `Could not take ${p.business_name} out of Instantly: ${err instanceof Error ? err.message : "error"}`);
    }
  }

  // 2b. Job invitations for jobs older than RESCUE_MAX_AGE_DAYS (or test jobs)
  // are out of date: take them out of the job rescue campaign before it sends.
  if (rescueId) {
    const cutoff = new Date(Date.now() - RESCUE_MAX_AGE_DAYS * 86_400_000).toISOString();
    const { data: sentRows } = await supabase
      .from("job_rescues")
      .select("id, email, business_name, brief_id")
      .eq("status", "sent")
      .limit(500);
    const sentList = (sentRows ?? []) as { id: string; email: string | null; business_name: string; brief_id: string }[];
    const briefIds = Array.from(new Set(sentList.map((r) => r.brief_id)));
    const { data: briefRows } = briefIds.length
      ? await supabase.from("job_briefs").select("id, created_at").in("id", briefIds)
      : { data: [] };
    const oldBriefs = new Set(
      ((briefRows ?? []) as { id: string; created_at: string }[]).filter((b) => b.created_at < cutoff).map((b) => b.id),
    );
    const stale = sentList.filter((r) => oldBriefs.has(r.brief_id) || !briefIds.includes(r.brief_id)).slice(0, 50);
    for (const row of stale) {
      try {
        const removed = row.email ? await removeLeadEverywhere(row.email, rescueId) : 0;
        await supabase.from("job_rescues").update({ status: "expired", reason: "Job too old to invite to" }).eq("id", row.id);
        await log.add("outreach", "done", `Withdrew an out-of-date job invitation to ${row.business_name} (${removed} lead${removed === 1 ? "" : "s"} removed).`);
      } catch (err) {
        await log.add("outreach", "failed", `Could not withdraw the job invitation to ${row.business_name}: ${err instanceof Error ? err.message : "error"}`);
        return; // do not switch the rescue campaign on while an old invitation is still in it
      }
    }
  }

  // 3. Footer address and today's caps.
  const per = perMailboxToday();
  let claim: Awaited<ReturnType<typeof prepareCampaign>>;
  let claimCap: number;
  let mailboxes: number;
  try {
    const current = await getCampaign(claimId);
    mailboxes = Math.max(current.email_list?.length ?? 0, 1);
    claimCap = Math.max(per * mailboxes - (rescueId ? RESCUE_DAILY_LIMIT : 0), 1);
    claim = await prepareCampaign(claimId, { address: footerAddress(), dailyLimit: claimCap, startDate: setting.from ?? today });
  } catch (err) {
    await log.add("outreach", "failed", `Claim campaign settings: ${err instanceof Error ? err.message : "error"}`);
    return;
  }
  await log.add(
    "outreach",
    "done",
    `Claim campaign: ${claim.filledAddress ? "footer address filled in, " : ""}cap ${claimCap} emails a day (${per} per mailbox x ${mailboxes} mailboxes, warm-up ramp).`,
  );
  if (rescueId) {
    try {
      const rescue = await prepareCampaign(rescueId, { address: footerAddress(), dailyLimit: RESCUE_DAILY_LIMIT, startDate: setting.from ?? today });
      if (rescue.state !== "active") await activateCampaign(rescueId);
      await log.add("outreach", "done", `Job rescue campaign on, cap ${RESCUE_DAILY_LIMIT} a day${rescue.filledAddress ? ", footer address filled in" : ""}.`);
    } catch (err) {
      await log.add("outreach", "failed", `Job rescue campaign: ${err instanceof Error ? err.message : "error"}`);
    }
  }

  // 4. Today's batch of new drafts that pass the legal check.
  const [{ data: readyRows }, suppressed] = await Promise.all([
    supabase.from("prospects").select("*").eq("status", "ready").order("created_at").limit(2000),
    loadSuppressions(supabase),
  ]);
  const ready = (readyRows ?? []) as Prospect[];
  // Drafts near live demand with no pilot go first; the rest stay first in, first out.
  const [demand, geo] = await Promise.all([lastDemandMap(supabase), loadGeoCache(supabase)]);
  const scoreOf = (p: Prospect) =>
    demand ? demandScore(pointFor(geo, prospectIso(p), prospectPlace(p)), prospectIso(p), demand.hotspots) : 0;
  const batch = rankByDemand(
    ready.filter((p) => emailEligibility(p, suppressed).ok),
    scoreOf,
  ).slice(0, claimCap);
  const nearDemand = batch.filter((p) => scoreOf(p) > 0);
  const added: string[] = [];
  const failures: string[] = [];
  for (const p of batch) {
    const v = leadVariables(p);
    const result = await addLeadToCampaign({ email: v.email, companyName: v.company_name, website: p.website, variables: v });
    if (result.ok) added.push(p.id);
    else failures.push(`${p.business_name}: ${result.error}`);
  }
  if (added.length) {
    await supabase
      .from("prospects")
      .update({ status: "emailed", emailed_at: new Date().toISOString(), email_count: 1 })
      .in("id", added);
  }
  const held = ready.length - batch.length;
  await log.add(
    "outreach",
    failures.length ? "failed" : "done",
    `Added ${added.length} new drafts to the claim campaign${nearDemand.length ? ` (${nearDemand.length} near places where jobs are appearing: ${Array.from(new Set(nearDemand.map((p) => p.city ?? p.region))).slice(0, 5).join(", ")})` : ""}.${held > 0 ? ` ${held} drafts held back (legal check, poor match or tomorrow's batch).` : ""}${failures.length ? ` Problems: ${failures.slice(0, 3).join("; ")}` : ""}`,
  );

  // 5. Switched on.
  if (claim.state !== "active") {
    await activateCampaign(claimId);
    await log.add("outreach", "done", "Switched the claim campaign on.");
  }
}
