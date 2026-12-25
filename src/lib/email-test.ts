import type { SupabaseClient } from "@supabase/supabase-js";
import { fillGeoCache, loadGeoCache, pointFor, prospectIso, prospectPlace, saveGeoCache } from "@/lib/demand";
import { EMAIL_TEST_CLEAR_CLAIMS, EMAIL_TEST_FULL_SIZE, EMAIL_TEST_MAX_JOB_AGE_DAYS } from "@/config/email-test";
import { JOB_CALL_PROSPECT_RADIUS_KM } from "@/config/job-calls";
import type { RunLog } from "@/lib/agents/store";
import {
  activateCampaign,
  addLeadToCampaign,
  createTestCampaign,
  prepareCampaign,
  removeLeadEverywhere,
  waitingEmails,
} from "@/lib/instantly";
import { type CallJob, near, openFoundJobs } from "@/lib/job-calls";
import type { Prospect } from "@/lib/outreach";
import { type EmailTestRow, type TestRegion, type TestVersion, loadEmailTest } from "@/lib/outreach-db";
import { leadVariables } from "@/lib/outreach-leads";

/**
 * A/B test of the first email to pilots who have only a private draft:
 *   A  "we drafted your profile, claim it"
 *   B  "someone near you is looking for a drone pilot, claim to see the job"
 *
 * Only pilots never emailed before, with a real found job near them, take part.
 * Each is given A or B at random and both versions run side by side: same
 * mailboxes, hours, follow-up days and daily amount. What counts is claimed
 * profiles. Run by the outreach autopilot, so its Pause button and safety
 * checks cover the test too.
 */

export { loadEmailTest };

const CAMPAIGNS_KEY = "email_test_campaigns";
type CampaignKey = `${TestRegion}_${TestVersion}`;
export type TestCampaigns = Partial<Record<CampaignKey, string>>;

export async function testCampaigns(supabase: SupabaseClient): Promise<TestCampaigns> {
  const { data, error } = await supabase.from("outreach_state").select("value").eq("key", CAMPAIGNS_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return JSON.parse((data?.value as string | undefined) ?? "{}") as TestCampaigns;
}

/** Random, in pairs, so the two versions stay the same size: the smaller group first, a coin toss when level. */
export function nextVersion(a: number, b: number, coin = Math.random): TestVersion {
  if (a !== b) return a < b ? "a" : "b";
  return coin() < 0.5 ? "a" : "b";
}

export interface TestScore {
  a: { sent: number; claimed: number };
  b: { sent: number; claimed: number };
  /** Set once the numbers are clear enough to act on. */
  verdict: string | null;
}

export function scoreTest(rows: Pick<EmailTestRow, "version" | "sent_at" | "claimed_at">[]): TestScore {
  const of = (version: TestVersion) => {
    const mine = rows.filter((r) => r.version === version && (r.sent_at || r.claimed_at));
    return { sent: mine.length, claimed: mine.filter((r) => r.claimed_at).length };
  };
  const a = of("a");
  const b = of("b");
  const names = { a: "claim-your-profile", b: "jobs-first" };
  let verdict: string | null = null;
  if (Math.max(a.claimed, b.claimed) >= EMAIL_TEST_CLEAR_CLAIMS && Math.min(a.claimed, b.claimed) === 0) {
    verdict = `The ${names[a.claimed ? "a" : "b"]} email is clearly ahead: ${Math.max(a.claimed, b.claimed)} claims against none.`;
  } else if (Math.min(a.sent, b.sent) >= EMAIL_TEST_FULL_SIZE) {
    verdict = `The test has reached its full size: ${a.claimed} claims from A and ${b.claimed} from B.`;
  }
  return { a, b, verdict };
}

/** The merge fields of either version. B says what claiming shows, no more than we know. */
export function testVariables(prospect: Prospect, job: CallJob): Record<string, string> {
  return {
    ...leadVariables(prospect),
    job_area: job.area,
    job_shows: job.timing && !/not stated/i.test(job.timing) ? "what they need and when" : "what they need",
  };
}

export interface TestRun {
  /** Pilots taken into the test today, so the claim campaign leaves them alone. */
  taken: Set<string>;
  /** Emails a day the test uses, out of each region's cap. */
  uses: Record<TestRegion, number>;
}

/** Runs one morning of the test. `queued` are drafts waiting unsent in the claim campaign. */
export async function runEmailTest(
  supabase: SupabaseClient,
  log: RunLog,
  input: {
    ready: Prospect[];
    queued: Prospect[];
    emailed: Prospect[];
    caps: Record<TestRegion, number>;
    source: Record<TestRegion, string | null>;
    address: string;
    startDate: string;
  },
): Promise<TestRun> {
  const run: TestRun = { taken: new Set(), uses: { us: 0, other: 0 } };
  const rows = await loadEmailTest(supabase);
  if (!rows) return run; // supabase/email-test-2026-12-25.sql has not been run
  const ids = await testCampaigns(supabase);
  const jobs = (await openFoundJobs(supabase, "job")).filter((job) => job.detail === "job");
  const byId = new Map([...input.ready, ...input.emailed].map((p) => [p.id, p]));
  const back = (id: string) => supabase.from("prospects").update({ status: "ready", emailed_at: null, email_count: 0 }).eq("id", id).eq("status", "emailed");

  // Who has been sent their first email since yesterday, and whose job closed before it went.
  const waiting = new Map<CampaignKey, Set<string>>();
  for (const key of Object.keys(ids) as CampaignKey[]) waiting.set(key, new Set(await waitingEmails(ids[key]!)));
  let live = rows;
  for (const row of rows) {
    if (row.sent_at || row.claimed_at || !row.prospect_id) continue;
    const key: CampaignKey = `${row.region}_${row.version}`;
    const email = byId.get(row.prospect_id)?.business_email?.toLowerCase();
    if (!email) continue;
    if (!waiting.get(key)?.has(email)) {
      row.sent_at = new Date().toISOString();
      await supabase.from("email_tests").update({ sent_at: row.sent_at }).eq("id", row.id);
    } else if (!jobs.some((job) => job.lead_id === row.lead_id)) {
      await removeLeadEverywhere(email, ids[key]);
      waiting.get(key)!.delete(email);
      await supabase.from("email_tests").delete().eq("id", row.id);
      await back(row.prospect_id);
      live = live.filter((r) => r !== row);
      run.taken.add(row.prospect_id); // back in line from tomorrow
    }
  }

  // Pilots never emailed, with a real job near them that is fresh enough to still be fresh when the email goes.
  const fresh = jobs.filter((job) => Date.now() - Date.parse(job.posted_on!) < EMAIL_TEST_MAX_JOB_AGE_DAYS * 86_400_000);
  const inTest = new Set(rows.map((r) => r.prospect_id));
  const open = [...input.queued, ...input.ready].filter((p) => !inTest.has(p.id));
  const geo = await loadGeoCache(supabase);
  if (fresh.length) {
    const wanted = open.flatMap((p) => (prospectPlace(p) ? [{ isoCode: prospectIso(p), place: prospectPlace(p)! }] : []));
    if (await fillGeoCache(geo, wanted)) await saveGeoCache(supabase, geo);
  }
  const candidates = open.flatMap((prospect) => {
    const at = pointFor(geo, prospectIso(prospect), prospectPlace(prospect));
    const job = at ? near(fresh, at, JOB_CALL_PROSPECT_RADIUS_KM)[0]?.job : undefined;
    return job ? [{ prospect, job }] : [];
  });

  const queuedIds = new Set(input.queued.map((p) => p.id));
  const problems: string[] = [];
  let added = 0;
  for (const region of ["other", "us"] as const) {
    const source = input.source[region];
    const here = candidates.filter(({ prospect }) => (prospect.country_code === "us") === (region === "us"));
    const mine = live.filter((r) => r.region === region);
    const stillWaiting = (waiting.get(`${region}_a`)?.size ?? 0) + (waiting.get(`${region}_b`)?.size ?? 0);
    // First emails still to go, plus follow-ups on days 4 and 11. At most two thirds of the region's emails.
    const recent = mine.filter((r) => r.sent_at && Date.now() - Date.parse(r.sent_at) < 12 * 86_400_000).length;
    const need = here.length + stillWaiting + Math.ceil((recent * 2) / 11);
    const each = Math.min(Math.ceil(need / 2), Math.floor(input.caps[region] / 3));
    if (!source || each < 1) continue;

    for (const version of ["a", "b"] as const) {
      const key: CampaignKey = `${region}_${version}`;
      if (!ids[key]) {
        ids[key] = await createTestCampaign(source, input.address, each, version, region);
        await supabase.from("outreach_state").upsert({ key: CAMPAIGNS_KEY, value: JSON.stringify(ids) }, { onConflict: "key" });
      }
    }
    const size = { a: mine.filter((r) => r.version === "a").length, b: mine.filter((r) => r.version === "b").length };
    for (const { prospect, job } of here.slice(0, Math.max(0, each * 2 - stillWaiting))) {
      const version = nextVersion(size.a, size.b);
      const { data: row, error } = await supabase
        .from("email_tests")
        .insert({ prospect_id: prospect.id, version, region, lead_id: job.lead_id })
        .select("id")
        .single();
      if (error) {
        problems.push(error.message);
        continue;
      }
      run.taken.add(prospect.id);
      const email = prospect.business_email!;
      // Out of the claim campaign first, so nobody can get both versions.
      const moved = !queuedIds.has(prospect.id) || (await removeLeadEverywhere(email, source).catch(() => 0)) > 0;
      const result = moved
        ? await addLeadToCampaign({ email, companyName: prospect.business_name, website: prospect.website, variables: testVariables(prospect, job) }, ids[`${region}_${version}`], false)
        : { ok: false, error: "could not be taken out of the claim campaign" };
      if (!result.ok) {
        problems.push(`${prospect.business_name}: ${result.error}`);
        await supabase.from("email_tests").delete().eq("id", row.id);
        if (moved && queuedIds.has(prospect.id)) await back(prospect.id);
        continue;
      }
      size[version] += 1;
      added += 1;
      await supabase.from("prospects").update({ status: "emailed", emailed_at: new Date().toISOString(), email_count: 1 }).eq("id", prospect.id);
    }

    for (const version of ["a", "b"] as const) {
      const id = ids[`${region}_${version}`]!;
      const ready = await prepareCampaign(id, { address: input.address, dailyLimit: each, startDate: input.startDate, newLeadsFirst: true });
      if (ready.state !== "active" && size[version] > 0) await activateCampaign(id);
    }
    run.uses[region] = each * 2;
  }

  const score = scoreTest(live);
  if (rows.length || added || problems.length) {
    await log.add(
      "outreach",
      problems.length ? "failed" : "done",
      `A/B test: A (claim your profile) ${score.a.claimed} claims from ${score.a.sent} pilots, B (jobs first) ${score.b.claimed} from ${score.b.sent}. ${added} pilots added today.${score.verdict ? ` ${score.verdict}` : ""}${problems.length ? ` Problems: ${problems.slice(0, 3).join("; ")}` : ""}`,
    );
  }
  return run;
}
