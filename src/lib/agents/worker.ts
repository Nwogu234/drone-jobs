import type { SupabaseClient } from "@supabase/supabase-js";
import {
  HEALTH_PAGES,
  RESCUE_AFTER_HOURS,
  RESCUE_MAX_AGE_DAYS,
  RESCUES_PER_RUN,
  SLOW_PAGE_MS,
} from "@/config/agents";
import { getMarket } from "@/config/markets";
import { absoluteUrl } from "@/config/site";
import { isTestName } from "@/config/test-data";
import { setActor } from "@/lib/actor";
import { RunLog, getSetting, saveState } from "@/lib/agents/store";
import { DOMAIN_CHECK_HOURS, type SendingDomain, checkDomain, suggestedStatus } from "@/lib/domain-health";
import { pingIndexNow, sitemapFingerprint, sitemapUrls } from "@/lib/indexnow";
import { rescueJob } from "@/lib/job-rescue";
import { runOutreachAutopilot } from "@/lib/outreach-autopilot";
import { runDemandRecruit } from "@/lib/demand-recruit";

/**
 * The Worker AI. Runs once a day (and when an admin presses "Run now") and
 * does the jobs that need no human judgement. It can only do the actions in
 * this file. It never spends or gives credits or money and never writes to
 * clients or pilots itself. Once the owner switches on the outreach autopilot
 * (Admin > Outreach), it also runs the cold email campaigns in Instantly,
 * inside the legal checks and the warm-up ramp (src/lib/outreach-autopilot.ts),
 * after looking for pilots where jobs are appearing (src/lib/demand-recruit.ts).
 */

const HOUR = 3_600_000;

export interface PageCheck {
  path: string;
  status: number | null;
  ms: number;
  ok: boolean;
  slow: boolean;
  error?: string;
}

export interface WorkerResult {
  ran: boolean;
  runId?: string;
  reason?: string;
  actions: number;
  failed: number;
}

/** 1. Jobs in our countries with no quote after a day: find pilots near them (job rescue). */
async function rescueQuietJobs(supabase: SupabaseClient, log: RunLog, deadline: number): Promise<void> {
  const now = Date.now();
  const { data: briefs, error } = await supabase
    .from("job_briefs")
    .select("id, created_at, country_code, client_name, job_location_query, service_slug, custom_title")
    .lte("created_at", new Date(now - RESCUE_AFTER_HOURS * HOUR).toISOString())
    .gte("created_at", new Date(now - RESCUE_MAX_AGE_DAYS * 24 * HOUR).toISOString())
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) {
    await log.add("job_rescue", "failed", `Could not read jobs: ${error.message}`);
    return;
  }
  const candidates = (briefs ?? []).filter((b) => getMarket(b.country_code) && !isTestName(b.client_name));
  if (candidates.length === 0) {
    await log.add("job_rescue", "skipped", "No job has gone a day without a quote.");
    return;
  }
  const ids = candidates.map((b) => b.id);
  const [{ data: bids }, { data: rescues }] = await Promise.all([
    supabase.from("bids").select("brief_id").in("brief_id", ids),
    supabase.from("job_rescues").select("brief_id, status").in("brief_id", ids),
  ]);
  const quoted = new Set((bids ?? []).map((b: { brief_id: string }) => b.brief_id));
  const rescued = new Set(
    (rescues ?? []).filter((r: { status: string }) => r.status !== "waiting").map((r: { brief_id: string }) => r.brief_id),
  );
  const quiet = candidates.filter((b) => !quoted.has(b.id) && !rescued.has(b.id));
  if (quiet.length === 0) {
    await log.add("job_rescue", "skipped", "Every job older than a day has a quote or was already rescued.");
    return;
  }
  for (const brief of quiet.slice(0, RESCUES_PER_RUN)) {
    const left = deadline - Date.now();
    if (left < 45_000) {
      await log.add("job_rescue", "skipped", `Out of time; ${quiet.length} job(s) left for the next run.`);
      return;
    }
    try {
      const report = await rescueJob(supabase, brief.id, Math.min(50_000, left - 10_000));
      await log.add(
        "job_rescue",
        "done",
        `Rescued the ${brief.custom_title ?? brief.service_slug} job in ${brief.job_location_query}: found ${report.found} businesses, emailed ${report.sent}${report.waiting ? `, ${report.waiting} waiting for the sending tool` : ""}.`,
        { briefId: brief.id, ...report },
      );
    } catch (err) {
      await log.add("job_rescue", "failed", `Rescue failed for job ${brief.id}: ${err instanceof Error ? err.message : "error"}`, {
        briefId: brief.id,
      });
    }
  }
}

/** 2. Check every cold-email domain against the blacklists and its email records. */
async function checkSendingDomains(supabase: SupabaseClient, log: RunLog): Promise<void> {
  const { data, error } = await supabase.from("sending_domains").select("*").neq("status", "retired");
  if (error) {
    await log.add("domain_check", "failed", `Could not read sending domains: ${error.message}`);
    return;
  }
  const cutoff = Date.now() - (DOMAIN_CHECK_HOURS / 2) * HOUR;
  const domains = ((data ?? []) as SendingDomain[]).filter(
    (d) => !d.last_checked_at || new Date(d.last_checked_at).getTime() < cutoff,
  );
  if (domains.length === 0) {
    await log.add("domain_check", "skipped", "All sending domains were checked recently.");
    return;
  }
  const flagged: string[] = [];
  await Promise.all(
    domains.slice(0, 20).map(async (d) => {
      try {
        const check = await checkDomain(d.domain);
        const update: Partial<SendingDomain> = { last_check: check, last_checked_at: check.checkedAt };
        if (d.status === "active" || d.status === "watch") update.status = suggestedStatus(check);
        await supabase.from("sending_domains").update(update).eq("id", d.id);
        if (update.status === "watch" || d.status === "listed") flagged.push(d.domain);
      } catch {
        flagged.push(`${d.domain} (check failed)`);
      }
    }),
  );
  await log.add(
    "domain_check",
    "done",
    flagged.length
      ? `Checked ${domains.length} domain(s). Needs a person: ${flagged.join(", ")}.`
      : `Checked ${domains.length} domain(s). All healthy.`,
    { checked: domains.map((d) => d.domain), flagged },
  );
}

/** 3. Open the main pages like a visitor would and time them. */
async function checkSite(log: RunLog): Promise<PageCheck[]> {
  const results = await Promise.all(
    HEALTH_PAGES.map(async (path): Promise<PageCheck> => {
      const started = Date.now();
      try {
        const response = await fetch(absoluteUrl(path), {
          cache: "no-store",
          signal: AbortSignal.timeout(20_000),
          headers: { "User-Agent": "HireADrone-WorkerAI/1.0 (site check)" },
        });
        const ms = Date.now() - started;
        return { path, status: response.status, ms, ok: response.ok, slow: ms > SLOW_PAGE_MS };
      } catch (err) {
        return { path, status: null, ms: Date.now() - started, ok: false, slow: false, error: err instanceof Error ? err.message : "error" };
      }
    }),
  );
  const broken = results.filter((r) => !r.ok);
  const slow = results.filter((r) => r.ok && r.slow);
  await log.add(
    "site_check",
    broken.length ? "failed" : "done",
    broken.length
      ? `${broken.length} page(s) not working: ${broken.map((r) => `${r.path} (${r.status ?? r.error})`).join(", ")}.`
      : `All ${results.length} pages open${slow.length ? `; slow: ${slow.map((r) => `${r.path} ${Math.round(r.ms / 1000)}s`).join(", ")}` : ""}.`,
    { results },
  );
  return results;
}

/** 4. When pages were added or changed, tell search engines (IndexNow). */
async function pingSearchEngines(log: RunLog, state: Record<string, unknown>): Promise<string | null> {
  const urls = sitemapUrls();
  const fingerprint = sitemapFingerprint(urls);
  if (state.sitemapFingerprint === fingerprint) {
    await log.add("indexnow", "skipped", `No new pages since the last ping (${urls.length} pages).`);
    return fingerprint;
  }
  const { submitted, failed } = await pingIndexNow(urls);
  if (failed && !submitted) {
    await log.add("indexnow", "failed", `Search engines did not accept the ping for ${failed} pages. Will try again next run.`);
    return (state.sitemapFingerprint as string) ?? null;
  }
  await log.add("indexnow", "done", `Told search engines about ${submitted} pages${failed ? ` (${failed} failed)` : ""}.`);
  return fingerprint;
}

export async function runWorkerAgent(supabase: SupabaseClient, trigger: string, budgetMs = 270_000): Promise<WorkerResult> {
  setActor({ type: "system", name: "Worker AI" });
  const deadline = Date.now() + budgetMs;
  const setting = await getSetting(supabase, "worker");
  if (!setting?.enabled) return { ran: false, reason: "The Worker AI is switched off.", actions: 0, failed: 0 };

  const log = new RunLog(supabase, "worker");
  await log.add("run", "done", `Started (${trigger}).`);
  const state = { ...(setting.state ?? {}) };

  const steps: [string, () => Promise<void>][] = [
    ["site_check", async () => {
      state.health = { checkedAt: new Date().toISOString(), pages: await checkSite(log) };
    }],
    ["domain_check", () => checkSendingDomains(supabase, log)],
    ["indexnow", async () => {
      state.sitemapFingerprint = await pingSearchEngines(log, state);
    }],
    ["job_rescue", () => rescueQuietJobs(supabase, log, deadline)],
    // Where jobs are appearing: find pilots there before today's emails go out.
    ["demand", async () => {
      const { map } = await runDemandRecruit(supabase, log, deadline - 60_000);
      state.demand = { at: map.at, hotspots: map.hotspots.length, top: map.hotspots.slice(0, 3).map((h) => h.label) };
    }],
    ["outreach", () => runOutreachAutopilot(supabase, log)],
  ];
  for (const [kind, step] of steps) {
    try {
      await step();
    } catch (err) {
      await log.add(kind, "failed", `Step crashed: ${err instanceof Error ? err.message : "error"}`);
    }
  }

  const failed = log.actions.filter((a) => a.status === "failed").length;
  state.lastRun = { at: new Date().toISOString(), trigger, runId: log.runId, failed };
  await saveState(supabase, "worker", state);
  await log.add("run", failed ? "failed" : "done", failed ? `Finished with ${failed} problem(s).` : "Finished. Everything worked.");
  return { ran: true, runId: log.runId, actions: log.actions.length, failed };
}
