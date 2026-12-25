import type { SupabaseClient } from "@supabase/supabase-js";
import {
  OUTREACH_MAX_BOUNCE_RATE,
  OUTREACH_MAX_UNSUBSCRIBE_RATE,
  OUTREACH_MIN_BOUNCES,
  OUTREACH_MIN_SENT,
  OUTREACH_MIN_UNSUBSCRIBES,
  OUTREACH_RAMP,
  OUTREACH_WARMUP_STARTED,
  RESCUE_DAILY_LIMIT,
  RESCUE_MAX_AGE_DAYS,
  US_SHARE_MAX,
  US_SHARE_MIN,
} from "@/config/agents";
import { JOB_CALL_DAILY_LIMIT } from "@/config/job-calls";
import { LEGAL, operatorLine } from "@/config/legal";
import { SITE } from "@/config/site";
import { openFinding, type RunLog } from "@/lib/agents/store";
import { adminNotificationEmail, sendEmails } from "@/lib/email";
import {
  activateCampaign,
  addLeadToCampaign,
  campaignStats,
  createUsCampaign,
  ensureDisclosure,
  getCampaign,
  pauseCampaign,
  prepareCampaign,
  removeLeadEverywhere,
  waitingEmails,
} from "@/lib/instantly";
import { emailEligibility, poorMatchReason, type Prospect } from "@/lib/outreach";
import { US_CAMPAIGN_KEY, getJobCalls, loadSuppressions, usCampaignId } from "@/lib/outreach-db";
import { leadVariables } from "@/lib/outreach-leads";
import { loadEmailTest, runEmailTest, scoreTest, testCampaigns } from "@/lib/email-test";
import { type Hotspot, demandScore, lastDemandMap, loadGeoCache, pointFor, prospectIso, prospectPlace, rankByDemand } from "@/lib/demand";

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
 *      near places where jobs are appearing first (src/lib/demand.ts), but
 *      only as many as Instantly can send: drafts still queued there come first.
 *      The A/B test of the first email (src/lib/email-test.ts) picks first.
 *   5. Makes sure the campaigns are switched on.
 *
 * US businesses get their own claim campaign (US working hours, and a line
 * saying the email is an advertisement, as CAN-SPAM asks). The site creates
 * it in Instantly the first time a US draft passes the legal check, and the
 * day's emails are split between it and the other campaign by demand.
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

/**
 * Share of the day's claim emails for the US campaign: US demand against
 * demand in the other countries we email, kept between US_SHARE_MIN and
 * US_SHARE_MAX. Half each when there is no demand data.
 */
export function usShare(hotspots: Hotspot[] | null | undefined): number {
  let us = 0;
  let other = 0;
  for (const h of hotspots ?? []) {
    if (!h.emailable || h.pilotsInRange > 0) continue;
    if (h.isoCode === "us") us += h.score;
    else other += h.score;
  }
  if (us + other <= 0) return 0.5;
  return Math.min(US_SHARE_MAX, Math.max(US_SHARE_MIN, us / (us + other)));
}

/** Splits the day's claim email cap between the US campaign and the other one. */
export function splitDailyCap(total: number, share: number, usOpen: boolean): { us: number; other: number } {
  if (!usOpen || total < 2) return { us: 0, other: Math.max(total, 1) };
  const us = Math.min(total - 1, Math.max(1, Math.round(total * share)));
  return { us, other: total - us };
}

/** Follow-ups a day for pilots emailed in the last FOLLOW_UP_DAYS: two each, on days 4 and 11. */
const FOLLOW_UP_DAYS = 11;
export function followUpsPerDay(recentlyEmailed: number): number {
  return Math.ceil((recentlyEmailed * 2) / FOLLOW_UP_DAYS);
}

/**
 * Hands emails one campaign has no use for today to the other. Without this,
 * 36 UK drafts waited in Instantly behind follow-ups on a cap of 6 a day while
 * the US campaign had room to spare (Dec 2026).
 */
export function shareSpare(caps: { us: number; other: number }, need: { us: number; other: number }): { us: number; other: number } {
  const total = caps.us + caps.other;
  if (caps.us === 0) return caps;
  if (need.us < caps.us && need.other > caps.other) {
    const us = Math.max(1, need.us, total - need.other);
    return { us, other: total - us };
  }
  if (need.other < caps.other && need.us > caps.us) {
    const other = Math.max(1, need.other, total - need.us);
    return { us: total - other, other };
  }
  return caps;
}

/** True when bounces or opt-outs are both frequent and numerous enough to pause sending. */
export function tooManyProblems(stats: { sent: number; bounced: number; unsubscribed: number }): boolean {
  if (stats.sent < OUTREACH_MIN_SENT) return false;
  const bounces = stats.bounced >= OUTREACH_MIN_BOUNCES && stats.bounced / stats.sent > OUTREACH_MAX_BOUNCE_RATE;
  const optOuts =
    stats.unsubscribed >= OUTREACH_MIN_UNSUBSCRIBES && stats.unsubscribed / stats.sent > OUTREACH_MAX_UNSUBSCRIBE_RATE;
  return bounces || optOuts;
}

/** Every campaign the site created itself, for pausing and safety checks. */
export async function createdCampaigns(supabase: SupabaseClient): Promise<(string | null)[]> {
  return [await usCampaignId(supabase), (await getJobCalls(supabase)).campaignId, ...Object.values(await testCampaigns(supabase))];
}

/** Stops every campaign now. Used by the owner's Pause button and the safety check. */
export async function pauseAllOutreach(extraIds: (string | null | undefined)[] = []): Promise<string[]> {
  const problems: string[] = [];
  for (const id of [process.env.INSTANTLY_CAMPAIGN_ID, process.env.INSTANTLY_RESCUE_CAMPAIGN_ID, ...extraIds]) {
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
  const problems = await pauseAllOutreach(await createdCampaigns(supabase));
  await setAutopilot(supabase, { ...setting, mode: "safety_paused", reason });
  await log.add("outreach", "failed", `Paused all cold email for safety: ${reason}${problems.length ? ` (pause problems: ${problems.join("; ")})` : ""}`);
  await openFinding(supabase, {
    key: "outreach:safety-pause",
    severity: "urgent",
    about: "business",
    title: "Cold email paused for safety",
    body: `${reason}. The Worker AI paused all the Instantly campaigns so the sending domain stays healthy. Check the addresses and the domain health page, then switch the outreach autopilot back on from Admin > Outreach.`,
  });
  const alert = adminNotificationEmail("Cold email paused for safety", [
    reason,
    "All the Instantly campaigns are paused. Switch the outreach autopilot back on from Admin > Outreach once it is fixed.",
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

  let usId = await usCampaignId(supabase);
  const jobCalls = await getJobCalls(supabase);

  // 1. Safety check on what has gone out so far.
  for (const [label, id] of [["Claim", claimId], ["US claim", usId], ["Job rescue", rescueId], ["Jobs near you", jobCalls.campaignId], ...Object.values(await testCampaigns(supabase)).map((id) => ["A/B test", id] as const)] as const) {
    if (!id) continue;
    const stats = await campaignStats(id);
    if (stats.sent < OUTREACH_MIN_SENT) continue;
    if (tooManyProblems(stats)) {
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

  // 3. Today's drafts that pass the legal check, and the day's caps.
  const [{ data: readyRows }, suppressed] = await Promise.all([
    supabase.from("prospects").select("*").eq("status", "ready").order("created_at").limit(2000),
    loadSuppressions(supabase),
  ]);
  const ready = (readyRows ?? []) as Prospect[];
  const eligible = ready.filter((p) => emailEligibility(p, suppressed).ok);
  const usReady = eligible.filter((p) => p.country_code === "us");
  const otherReady = eligible.filter((p) => p.country_code !== "us");
  const [demand, geo] = await Promise.all([lastDemandMap(supabase), loadGeoCache(supabase)]);

  const per = perMailboxToday();
  let claim: Awaited<ReturnType<typeof prepareCampaign>>;
  let totalCap: number;
  let mailboxes: number;
  try {
    const current = await getCampaign(claimId);
    mailboxes = Math.max(current.email_list?.length ?? 0, 1);
    totalCap = Math.max(per * mailboxes - (rescueId ? RESCUE_DAILY_LIMIT : 0) - (jobCalls.mode === "on" ? JOB_CALL_DAILY_LIMIT : 0), 1);
  } catch (err) {
    await log.add("outreach", "failed", `Claim campaign settings: ${err instanceof Error ? err.message : "error"}`);
    return;
  }
  // 3b. Drafts Instantly has not emailed yet. Their 30 days (DRAFT_RETENTION_DAYS)
  // and their job emails count from the first email, so the date moves on until it is sent.
  let waiting: Record<"us" | "other", Set<string>>;
  try {
    const [other, us] = await Promise.all([waitingEmails(claimId), usId ? waitingEmails(usId) : []]);
    waiting = { other: new Set(other), us: new Set(us) };
  } catch (err) {
    await log.add("outreach", "failed", `Could not read who is still waiting in Instantly, so no drafts were added today: ${err instanceof Error ? err.message : "error"}`);
    return;
  }
  const isWaiting = (p: Prospect) => {
    const email = p.business_email?.toLowerCase() ?? "";
    return waiting.us.has(email) || waiting.other.has(email);
  };
  const emailed = (emailedRows ?? []) as Prospect[];
  const queued = emailed.filter(isWaiting).map((p) => p.id);
  for (let i = 0; i < queued.length; i += 100) {
    await supabase.from("prospects").update({ emailed_at: new Date().toISOString() }).in("id", queued.slice(i, i + 100));
  }
  const recent = emailed.filter((p) => !isWaiting(p) && Date.now() - Date.parse(p.emailed_at ?? "") < FOLLOW_UP_DAYS * 86_400_000);
  const recentUs = recent.filter((p) => p.country_code === "us").length;

  const share = usShare(demand?.hotspots);
  const caps = shareSpare(splitDailyCap(totalCap, share, Boolean(usId) || usReady.length > 0), {
    us: waiting.us.size + usReady.length + followUpsPerDay(recentUs),
    other: waiting.other.size + otherReady.length + followUpsPerDay(recent.length - recentUs),
  });

  // The US campaign: created the first time a US draft passes the legal check.
  if (!usId && caps.us > 0) {
    try {
      usId = await createUsCampaign(claimId, footerAddress(), caps.us);
      await supabase.from("outreach_state").upsert({ key: US_CAMPAIGN_KEY, value: usId }, { onConflict: "key" });
      await log.add("outreach", "done", "Created the US claim campaign in Instantly: same emails and mailboxes, US Central working hours, and a line saying it is an advertisement (CAN-SPAM).");
    } catch (err) {
      await log.add("outreach", "failed", `Could not create the US claim campaign, so no US emails today: ${err instanceof Error ? err.message : "error"}`);
    }
  }
  const usCap = usId ? caps.us : 0;
  const regionCap = { us: usCap, other: totalCap - usCap };

  // 3c. The A/B test of the first email takes its pilots and its share of the day first.
  let test: Awaited<ReturnType<typeof runEmailTest>> = { taken: new Set(), uses: { us: 0, other: 0 } };
  try {
    test = await runEmailTest(supabase, log, {
      ready: eligible,
      queued: emailed.filter((p) => isWaiting(p) && emailEligibility(p, suppressed).ok),
      emailed,
      caps: regionCap,
      source: { us: usId, other: claimId },
      address: footerAddress(),
      startDate: setting.from ?? today,
    });
    const verdict = scoreTest((await loadEmailTest(supabase)) ?? []).verdict;
    if (verdict && (await openFinding(supabase, { key: "outreach:email-test", severity: "info", about: "business", title: "The A/B test of pilot emails has an answer", body: verdict }))) {
      const alert = adminNotificationEmail("The A/B test of pilot emails has an answer", [verdict, "Tell Claude which email to keep."]);
      if (alert) await sendEmails([alert]).catch(() => undefined);
    }
  } catch (err) {
    await log.add("outreach", "failed", `A/B test: ${err instanceof Error ? err.message : "error"}`);
  }
  for (const id of Array.from(test.taken)) {
    const email = emailed.find((p) => p.id === id)?.business_email?.toLowerCase();
    if (email) waiting[waiting.us.has(email) ? "us" : "other"].delete(email);
  }
  const claimCap = Math.max(1, regionCap.other - test.uses.other);
  const usClaimCap = Math.max(1, regionCap.us - test.uses.us);

  try {
    claim = await prepareCampaign(claimId, { address: footerAddress(), dailyLimit: claimCap, startDate: setting.from ?? today, newLeadsFirst: waiting.other.size > 0 });
  } catch (err) {
    await log.add("outreach", "failed", `Claim campaign settings: ${err instanceof Error ? err.message : "error"}`);
    return;
  }
  await log.add(
    "outreach",
    "done",
    `Claim campaign: ${claim.filledAddress ? "footer address filled in, " : ""}cap ${claimCap} emails a day${usCap ? ` and US claim campaign ${usClaimCap} a day (${Math.round(share * 100)}% by where jobs are appearing)` : ""} (${per} per mailbox x ${mailboxes} mailboxes, warm-up ramp).`,
  );
  let us: Awaited<ReturnType<typeof prepareCampaign>> | null = null;
  if (usId && usCap > 0) {
    try {
      us = await prepareCampaign(usId, { address: footerAddress(), dailyLimit: usClaimCap, startDate: setting.from ?? today, newLeadsFirst: waiting.us.size > 0 });
      if (await ensureDisclosure(usId)) await log.add("outreach", "done", "Added the advertisement line to the US claim emails.");
    } catch (err) {
      us = null;
      await log.add("outreach", "failed", `US claim campaign settings, so no US emails today: ${err instanceof Error ? err.message : "error"}`);
    }
  }
  if (rescueId) {
    try {
      const rescue = await prepareCampaign(rescueId, { address: footerAddress(), dailyLimit: RESCUE_DAILY_LIMIT, startDate: setting.from ?? today });
      // Job invitations can go to US businesses too, so they carry the advertisement line.
      const added = await ensureDisclosure(rescueId);
      if (rescue.state !== "active") await activateCampaign(rescueId);
      await log.add("outreach", "done", `Job rescue campaign on, cap ${RESCUE_DAILY_LIMIT} a day${rescue.filledAddress ? ", footer address filled in" : ""}${added ? ", advertisement line added" : ""}.`);
    } catch (err) {
      await log.add("outreach", "failed", `Job rescue campaign: ${err instanceof Error ? err.message : "error"}`);
    }
  }

  // 4. Today's batch: drafts near live demand with no pilot go first; the rest stay first in, first out.
  const scoreOf = (p: Prospect) =>
    demand ? demandScore(pointFor(geo, prospectIso(p), prospectPlace(p)), prospectIso(p), demand.hotspots) : 0;
  const plan: { prospect: Prospect; campaign: string | undefined }[] = [
    ...rankByDemand(otherReady.filter((p) => !test.taken.has(p.id)), scoreOf).slice(0, Math.max(0, claimCap - waiting.other.size)).map((prospect) => ({ prospect, campaign: undefined })),
    ...(us && usId ? rankByDemand(usReady.filter((p) => !test.taken.has(p.id)), scoreOf).slice(0, Math.max(0, usClaimCap - waiting.us.size)).map((prospect) => ({ prospect, campaign: usId! })) : []),
  ];
  const batch = plan.map((x) => x.prospect);
  const nearDemand = batch.filter((p) => scoreOf(p) > 0);
  const added: string[] = [];
  const failures: string[] = [];
  for (const { prospect: p, campaign } of plan) {
    const v = leadVariables(p);
    const result = await addLeadToCampaign({ email: v.email, companyName: v.company_name, website: p.website, variables: v }, campaign);
    if (result.ok) added.push(p.id);
    else failures.push(`${p.business_name}: ${result.error}`);
  }
  if (added.length) {
    await supabase
      .from("prospects")
      .update({ status: "emailed", emailed_at: new Date().toISOString(), email_count: 1 })
      .in("id", added);
  }
  const addedUs = plan.filter((x) => x.campaign && added.includes(x.prospect.id)).length;
  const held = ready.length - batch.length;
  await log.add(
    "outreach",
    failures.length ? "failed" : "done",
    `Added ${added.length} new drafts to the claim campaigns${addedUs ? ` (${addedUs} in the US)` : ""}${nearDemand.length ? ` (${nearDemand.length} near places where jobs are appearing: ${Array.from(new Set(nearDemand.map((p) => p.city ?? p.region))).slice(0, 5).join(", ")})` : ""}.${queued.length ? ` ${queued.length} added earlier are still waiting for their first email.` : ""}${held > 0 ? ` ${held} drafts held back (legal check, poor match or tomorrow's batch).` : ""}${failures.length ? ` Problems: ${failures.slice(0, 3).join("; ")}` : ""}`,
  );

  // 5. Switched on.
  if (claim.state !== "active") {
    await activateCampaign(claimId);
    await log.add("outreach", "done", "Switched the claim campaign on.");
  }
  if (us && usId && us.state !== "active") {
    await activateCampaign(usId);
    await log.add("outreach", "done", "Switched the US claim campaign on.");
  }
}
