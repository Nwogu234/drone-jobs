import type { SupabaseClient } from "@supabase/supabase-js";
import {
  JOB_CALL_AGREED_MAX_AGE_DAYS,
  JOB_CALL_DAILY_LIMIT,
  JOB_CALL_MAX_AGE_DAYS,
  JOB_CALL_PROSPECT_DAYS,
  JOB_CALL_PROSPECT_RADIUS_KM,
  JOB_CALL_WHOLE_COUNTRY,
} from "@/config/job-calls";
import { isTestName } from "@/config/test-data";
import { fillGeoCache, loadGeoCache, plainArea, pointFor, prospectIso, prospectPlace, saveGeoCache } from "@/lib/demand";
import { jobCallEmail, sendEmails } from "@/lib/email";
import { type FoundJob, OPEN_STATUSES, TRACKS, countryLabel, toFoundJob } from "@/lib/found-jobs";
import { DEFAULT_TRAVEL_RADIUS_KM, type GeoPoint, haversineKm } from "@/lib/geo";
import { activateCampaign, addLeadToCampaign, checkJobCallCampaign, createJobCallCampaign, pauseCampaign } from "@/lib/instantly";
import { type Prospect, emailEligibility } from "@/lib/outreach";
import { footerAddress, getAutopilot } from "@/lib/outreach-autopilot";
import { type JobCallSetting, getJobCalls, loadEmailTest, loadSuppressions, setJobCalls } from "@/lib/outreach-db";
import { leadVariables } from "@/lib/outreach-leads";
import { selectAll } from "@/lib/select-all";
import type { Pilot } from "@/lib/types";

/**
 * Tells pilots by email about one-off jobs found near them (/admin/found-jobs).
 * Full-time vacancies are never included.
 *
 *   Signed-up pilots   from the site's own address, within their travel distance
 *                      (or their whole country, see JOB_CALL_WHOLE_COUNTRY),
 *                      unless they switched job emails off
 *   Pilots with only a private draft
 *                      through Instantly, one email each, and only where the
 *                      cold email rules in src/lib/outreach.ts allow it
 *
 * Signed-up pilots hear what is needed, when and the pay, never who posted it.
 * Until the poster says yes, pilots with only a draft hear a count for the area
 * ("area") or the same as signed-up pilots ("job"), as the owner chose.
 * Off until switched on.
 */

const DAY = 86_400_000;

type Detail = JobCallSetting["detail"];

export interface CallJob extends FoundJob, GeoPoint {
  latitude: number;
  longitude: number;
  area: string;
  detail: Detail;
}

export interface PlannedCall<T> {
  to: T;
  jobs: { job: CallJob; distanceKm: number }[];
}

export interface JobCallPlan {
  setting: JobCallSetting;
  pilots: PlannedCall<Pilot>[];
  prospects: PlannedCall<Prospect>[];
}

/** "London (Canary Wharf / River Thames)" -> "London": wide enough not to point at one post. */
export function jobArea(place: string): string {
  return plainArea(place.split(/[(/]| or nearby/i)[0].replace(/[\s,]+$/, "").trim());
}

/** What is needed, without the poster's own job number. Null when it names the poster. */
function safeNeed(job: FoundJob): string | null {
  const need = job.what.replace(/\s*\(?\bjob\s*(no\.?|number)?\s*#?\s*\d+\)?/gi, "").trim().replace(/[<>{}]/g, "").replace(/\.$/, "");
  const who = job.who.trim().toLowerCase();
  return !need || (who.length > 2 && need.toLowerCase().includes(who)) ? null : need;
}

function openJobs(rows: Record<string, unknown>[], detail: Detail, now: number): CallJob[] {
  return rows.flatMap((row) => {
    const job = toFoundJob("one_off", row);
    if (job.latitude === null || job.longitude === null || !job.place || !job.posted_on) return [];
    const agreed = job.status === TRACKS.one_off.yes;
    const age = (now - Date.parse(job.posted_on)) / DAY;
    if (age > (agreed ? JOB_CALL_AGREED_MAX_AGE_DAYS : JOB_CALL_MAX_AGE_DAYS)) return [];
    const area = jobArea(job.place);
    if (!area) return [];
    const show = (agreed || detail === "job") && safeNeed(job) !== null;
    if (!show && age > JOB_CALL_MAX_AGE_DAYS) return [];
    return [{ ...job, latitude: job.latitude, longitude: job.longitude, area, detail: show ? ("job" as const) : ("area" as const) }];
  });
}

async function openRows(supabase: SupabaseClient, now: number): Promise<Record<string, unknown>[]> {
  const found = await supabase
    .from(TRACKS.one_off.table)
    .select("*")
    .in("status", OPEN_STATUSES.one_off)
    .gte("posted_on", new Date(now - JOB_CALL_AGREED_MAX_AGE_DAYS * DAY).toISOString().slice(0, 10))
    .limit(1000);
  if (found.error) throw new Error(found.error.message);
  return found.data;
}

/** Found one-off jobs that are recent, open and on the map. */
export async function openFoundJobs(supabase: SupabaseClient, detail: Detail, now = Date.now()): Promise<CallJob[]> {
  return openJobs(await openRows(supabase, now), detail, now);
}

/** What a pilot who claimed a profile sees of one job. Never who posted it. Null when there is nothing to show. */
export function jobFacts(job: CallJob): { need: string; when: string | null; pay: string | null } | null {
  const need = job.detail === "job" ? safeNeed(job) : null;
  if (!need) return null;
  return {
    need,
    when: job.timing && !/not stated/i.test(job.timing) ? job.timing : null,
    pay: job.pay && !/not stated|^asks/i.test(job.pay) ? job.pay : null,
  };
}

/** The sentences that tell a pilot about their jobs, one per area or job. */
export function callParagraphs(jobs: CallJob[]): string[] {
  const counts = new Map<string, number>();
  for (const job of jobs) if (job.detail === "area") counts.set(job.area, (counts.get(job.area) ?? 0) + 1);
  const lines = Array.from(counts, ([area, n]) =>
    n === 1
      ? `In the last two weeks we have seen a public request for a drone pilot around ${area}.`
      : `In the last two weeks we have seen ${n} public requests for a drone pilot around ${area}.`,
  );
  const requests = Array.from(counts.values()).reduce((sum, n) => sum + n, 0);
  if (requests === 1) lines.push("The person asking is not our client yet, and may have found a pilot already.");
  if (requests > 1) lines.push("The people asking are not our clients yet, and some may have found a pilot already.");

  for (const job of jobs) {
    if (job.detail !== "job") continue;
    const posted = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(job.posted_on!));
    const { need, when, pay } = jobFacts(job)!;
    const facts = [`${need}. Area: ${job.area}.`, when ? `When: ${when}.` : "", pay ? `Pay: ${pay}.` : ""].filter(Boolean);
    const truth =
      job.status === TRACKS.one_off.yes
        ? "They have told us they are happy to hear from pilots."
        : "They are not our client yet, and may have found a pilot already.";
    lines.push(`Posted publicly on ${posted}: ${facts.join(" ")} ${truth}`);
  }
  return lines;
}

export function near(jobs: CallJob[], at: GeoPoint, radiusKm: number) {
  return jobs
    .map((job) => ({ job, distanceKm: Math.round(haversineKm(job, at)) }))
    .filter(({ distanceKm }) => distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

interface SentRow {
  id: string;
  lead_id: string;
  detail: Detail;
  pilot_id: string | null;
  prospect_id: string | null;
}

/**
 * Who would be told about what right now. Sends nothing. Places not looked up
 * before are only looked up when `lookUp` is set (one a second).
 */
export async function planJobCalls(
  supabase: SupabaseClient,
  setting: JobCallSetting,
  options: { lookUp?: boolean; now?: number } = {},
): Promise<JobCallPlan> {
  const now = options.now ?? Date.now();
  const plan: JobCallPlan = { setting, pilots: [], prospects: [] };
  const rows = await openRows(supabase, now);
  const jobs = openJobs(rows, "job", now);
  const draftJobs = openJobs(rows, setting.detail, now);
  if (jobs.length === 0) return plan;

  const [pilots, prospects, sent, replies, suppressed, geo, tested] = await Promise.all([
    supabase.from("pilots").select("*").eq("is_verified", true).is("suspended_at", null).is("email_alerts_off_at", null).limit(1000),
    supabase
      .from("prospects")
      .select("*")
      .eq("status", "emailed")
      .is("claimed_pilot_id", null)
      .gte("emailed_at", new Date(now - (JOB_CALL_PROSPECT_DAYS.to + 1) * DAY).toISOString())
      .lte("emailed_at", new Date(now - JOB_CALL_PROSPECT_DAYS.from * DAY).toISOString())
      .order("emailed_at")
      .limit(1000),
    selectAll<SentRow>((from, to) =>
      supabase.from("job_call_sends").select("id, lead_id, detail, pilot_id, prospect_id").order("id").range(from, to),
    ),
    selectAll<{ from_email: string }>((from, to) =>
      supabase.from("outreach_replies").select("from_email").eq("automatic", false).order("id").range(from, to),
    ),
    loadSuppressions(supabase),
    loadGeoCache(supabase),
    loadEmailTest(supabase),
  ]);
  if (pilots.error) throw new Error(pilots.error.message);
  if (prospects.error) throw new Error(prospects.error.message);

  const told = new Set(sent.map((s) => `${s.pilot_id}|${s.lead_id}|${s.detail}`));
  for (const pilot of pilots.data as Pilot[]) {
    if (isTestName(pilot.business_name) || suppressed.has(pilot.email.toLowerCase())) continue;
    const at = { latitude: pilot.latitude, longitude: pilot.longitude };
    const reach = JOB_CALL_WHOLE_COUNTRY.includes(pilot.country_code)
      ? near(jobs.filter((job) => countryLabel(job.country) === countryLabel(pilot.country_code)), at, Infinity)
      : near(jobs, at, pilot.travel_radius_km ?? DEFAULT_TRAVEL_RADIUS_KM);
    const mine = reach.filter(
      // Once told what a job is, never again. Told only of the area: again when the poster says yes.
      ({ job }) => !told.has(`${pilot.id}|${job.lead_id}|${job.detail}`) && !told.has(`${pilot.id}|${job.lead_id}|job`),
    );
    if (mine.length) plan.pilots.push({ to: pilot, jobs: mine });
  }

  // Pilots without a profile. Someone who replied is in conversation with us, so they get no automatic email.
  const written = new Set(sent.map((s) => s.prospect_id));
  const replied = new Set(replies.map((r) => r.from_email));
  // Pilots in the A/B test get only the emails of their version.
  const inTest = new Set((tested ?? []).map((t) => t.prospect_id));
  const signedUp = new Set((pilots.data as Pilot[]).map((p) => p.email.toLowerCase()));
  const open = (prospects.data as Prospect[]).filter((p) => {
    const email = p.business_email?.toLowerCase() ?? "";
    return emailEligibility(p, suppressed).ok && !written.has(p.id) && !inTest.has(p.id) && !replied.has(email) && !signedUp.has(email);
  });
  if (options.lookUp) {
    const wanted = open.flatMap((p) => (prospectPlace(p) ? [{ isoCode: prospectIso(p), place: prospectPlace(p)! }] : []));
    if (await fillGeoCache(geo, wanted)) await saveGeoCache(supabase, geo);
  }
  for (const prospect of open) {
    const at = pointFor(geo, prospectIso(prospect), prospectPlace(prospect));
    const mine = at ? near(draftJobs, at, JOB_CALL_PROSPECT_RADIUS_KM) : [];
    if (mine.length) plan.prospects.push({ to: prospect, jobs: mine });
  }
  return plan;
}

const areasOf = (jobs: PlannedCall<unknown>["jobs"]) => Array.from(new Set(jobs.map(({ job }) => job.area)));

async function record(supabase: SupabaseClient, who: { pilot_id: string } | { prospect_id: string }, jobs: PlannedCall<unknown>["jobs"]) {
  const { data, error } = await supabase
    .from("job_call_sends")
    .insert(jobs.map(({ job, distanceKm }) => ({ ...who, lead_id: job.lead_id, detail: job.detail, distance_km: distanceKm })))
    .select("id");
  // Another run got there first, or the note could not be saved: either way, do not send.
  if (error) console.error("[job-calls] not sent, could not be recorded", error.message);
  return error ? null : data.map((row) => row.id as string);
}

/**
 * The email to a pilot who just claimed a profile after being told about a job:
 * the job itself, whatever distance they set. Null when it has closed since.
 */
export async function claimedJobEmail(supabase: SupabaseClient, pilot: Pilot, leadId: string) {
  const jobs = near((await openFoundJobs(supabase, "job")).filter((j) => j.lead_id === leadId && j.detail === "job"), pilot, Infinity);
  if (!jobs.length || !(await record(supabase, { pilot_id: pilot.id }, jobs))) return null;
  return jobCallEmail(pilot, areasOf(jobs), callParagraphs(jobs.map(({ job }) => job)));
}

export interface JobCallResult {
  mode: "off" | "on";
  pilots: number;
  prospects: number;
  problems: string[];
}

/** Sends what planJobCalls() lists. Run after each radar scan. */
export async function runJobCalls(supabase: SupabaseClient): Promise<JobCallResult> {
  const setting = await getJobCalls(supabase);
  const result: JobCallResult = { mode: setting.mode, pilots: 0, prospects: 0, problems: [] };
  if (setting.mode === "off") return result;
  const plan = await planJobCalls(supabase, setting, { lookUp: true });

  for (const { to: pilot, jobs } of plan.pilots) {
    if (!(await record(supabase, { pilot_id: pilot.id }, jobs))) continue;
    // A failed send waits in the outbox and is tried again.
    await sendEmails([jobCallEmail(pilot, areasOf(jobs), callParagraphs(jobs.map(({ job }) => job)))]);
    result.pilots += 1;
  }

  const claimId = process.env.INSTANTLY_CAMPAIGN_ID;
  if (!plan.prospects.length || !process.env.INSTANTLY_API_KEY || !claimId) return result;
  // The owner's Pause button and the safety pause stop these too.
  if ((await getAutopilot(supabase)).mode !== "on") return result;
  const since = new Date(new Date().toISOString().slice(0, 10)).toISOString();
  const today = await supabase
    .from("job_call_sends")
    .select("id", { count: "exact", head: true })
    .not("prospect_id", "is", null)
    .gte("created_at", since);
  if (today.error) throw new Error(today.error.message);
  const batch = plan.prospects.slice(0, Math.max(0, JOB_CALL_DAILY_LIMIT - (today.count ?? 0)));
  if (!batch.length) return result;

  try {
    let campaignId = setting.campaignId;
    let state = campaignId ? await checkJobCallCampaign(campaignId, footerAddress()) : null;
    // A paused campaign may still hold old emails, so it stays paused and a fresh one takes over.
    if (!campaignId || state === "paused") {
      campaignId = await createJobCallCampaign(claimId, footerAddress(), JOB_CALL_DAILY_LIMIT);
      await setJobCalls(supabase, { ...setting, campaignId });
      state = await checkJobCallCampaign(campaignId, footerAddress());
    }
    for (const { to: prospect, jobs } of batch) {
      // One email per person, so one row: their nearest job.
      const ids = await record(supabase, { prospect_id: prospect.id }, jobs.slice(0, 1));
      if (!ids) continue;
      const added = await addLeadToCampaign(
        {
          email: prospect.business_email!,
          companyName: prospect.business_name,
          website: prospect.website,
          variables: {
            ...leadVariables(prospect),
            job_area: jobs[0].job.area,
            job_call: callParagraphs(jobs.map(({ job }) => job)).join(" "),
          },
        },
        campaignId,
        false,
      );
      if (!added.ok) {
        await supabase.from("job_call_sends").delete().in("id", ids);
        result.problems.push(`${prospect.business_name}: ${added.error}`);
        continue;
      }
      result.prospects += 1;
      await supabase.from("prospects").update({ email_count: prospect.email_count + 1 }).eq("id", prospect.id);
    }
    if (result.prospects && state !== "active") await activateCampaign(campaignId);
  } catch (error) {
    result.problems.push(error instanceof Error ? error.message : "Instantly failed");
  }
  return result;
}

/** The owner's switch. Off also pauses the Instantly campaign, so nothing already queued goes out. */
export async function switchJobCalls(supabase: SupabaseClient, mode: "off" | "on", detail: Detail): Promise<void> {
  const current = await getJobCalls(supabase);
  await setJobCalls(supabase, { ...current, mode, detail });
  if (mode === "off" && current.campaignId) await pauseCampaign(current.campaignId);
}
