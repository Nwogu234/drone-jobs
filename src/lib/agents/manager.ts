import type { SupabaseClient } from "@supabase/supabase-js";
import { AGENT_LABELS } from "@/config/agents";
import { getMarket } from "@/config/markets";
import { isFollowupDue } from "@/config/radar";
import { SITE, absoluteUrl } from "@/config/site";
import { isTestName } from "@/config/test-data";
import { setActor } from "@/lib/actor";
import { askClaude } from "@/lib/agents/claude";
import {
  type FindingInput,
  RunLog,
  closeMissingFindings,
  getSetting,
  openFinding,
  saveState,
} from "@/lib/agents/store";
import type { PageCheck } from "@/lib/agents/worker";
import { adminNotificationEmail, sendEmail } from "@/lib/email";

/**
 * The Manager AI. Once a day it checks:
 *  - the Worker AI (did it run, did anything fail, is the site up),
 *  - the human workers (radar replies, follow-ups, daily reports, spot checks of posted links),
 *  - the business (jobs without quotes, hand-match jobs, disputes waiting, new pilots to check),
 * opens findings for people to act on, closes the ones that are fixed, and
 * writes the owner's briefing. It reports and flags. It does not punish,
 * pay, refund or change anyone's account: people make those decisions.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

interface WorkerPerson {
  id: string;
  name: string;
  last_login_at: string | null;
}

export interface WorkerDay {
  id: string;
  name: string;
  posted: number;
  skipped: number;
  followupsChecked: number;
  followupsOverdue: number;
  reportYesterday: boolean;
  lastLogin: string | null;
}

export interface ManagerFacts {
  at: string;
  workerAi: { enabled: boolean; lastRunAt: string | null; failedSteps: string[]; brokenPages: string[]; slowPages: string[] };
  radar: { lastScanAt: string | null; waiting: number; oldestWaitingHours: number | null; sourcesOff: string[] };
  jobs: { new24h: number; quiet: { id: string; where: string; hours: number }[]; handMatch7d: number };
  pilots: { new24h: { name: string; licence: string | null; insured: boolean | null }[] };
  disputes: { awaitingReview: number; appealed: number };
  domains: { needsPerson: string[] };
  workers: WorkerDay[];
  week: { jobs: number; quotes: number; pilots: number; creditsBought: number; claims: number };
}

function hoursSince(iso: string | null | undefined): number | null {
  return iso ? Math.round((Date.now() - new Date(iso).getTime()) / HOUR) : null;
}

/** Yesterday's date (UK), and whether it was a working day. */
function yesterdayUk(): { date: string; workday: boolean } {
  const d = new Date(Date.now() - DAY);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short" }).format(d);
  return { date, workday: day !== "Sat" && day !== "Sun" };
}

export async function gatherFacts(supabase: SupabaseClient): Promise<ManagerFacts> {
  const now = Date.now();
  const since24 = new Date(now - DAY).toISOString();
  const since7d = new Date(now - 7 * DAY).toISOString();
  const yesterday = yesterdayUk();

  const [
    workerSetting,
    lastScan,
    waitingLeads,
    briefs7d,
    pilots7d,
    disputes,
    domains,
    people,
    posted14d,
    reports,
    bids7d,
    credits7d,
    claims7d,
  ] = await Promise.all([
    getSetting(supabase, "worker"),
    supabase.from("radar_scans").select("started_at, notes").order("started_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("radar_leads").select("found_at").eq("status", "new").order("found_at", { ascending: true }).limit(500),
    supabase
      .from("job_briefs")
      .select("id, created_at, country_code, client_name, job_location_query, matched_pilot_ids")
      .gte("created_at", since7d)
      .limit(1000),
    supabase
      .from("pilots")
      .select("id, created_at, business_name, regulator_license_id, has_commercial_insurance")
      .gte("created_at", since7d)
      .limit(1000),
    supabase.from("disputes").select("status").in("status", ["awaiting_review", "appealed"]),
    supabase.from("sending_domains").select("domain, status, last_checked_at").in("status", ["watch", "listed"]),
    supabase.from("admin_users").select("id, name, last_login_at").eq("role", "worker").eq("is_active", true),
    supabase
      .from("radar_leads")
      .select("id, status, handled_by, handled_at, reply_url, followup_at, followup_count")
      .in("status", ["posted", "skipped"])
      .gte("handled_at", new Date(now - 14 * DAY).toISOString())
      .limit(2000),
    supabase.from("worker_reports").select("admin_user_id, report_date").eq("report_date", yesterday.date),
    supabase.from("bids").select("brief_id, created_at").gte("created_at", since7d).limit(5000),
    supabase.from("credit_ledger").select("delta").eq("reason", "purchase").gte("created_at", since7d).limit(5000),
    supabase.from("prospects").select("id").eq("status", "claimed").gte("claimed_at", since7d).limit(1000),
  ]);

  const state = (workerSetting?.state ?? {}) as {
    health?: { pages?: PageCheck[] };
    lastRun?: { runId?: string };
  };
  const lastRunId = state.lastRun?.runId;
  let failedSteps: string[] = [];
  if (lastRunId) {
    const { data } = await supabase
      .from("agent_actions")
      .select("kind, summary")
      .eq("run_id", lastRunId)
      .eq("status", "failed")
      .neq("kind", "run");
    failedSteps = (data ?? []).map((a: { kind: string; summary: string }) => `${a.kind}: ${a.summary}`);
  }
  const pages = state.health?.pages ?? [];

  const realBriefs = (briefs7d.data ?? []).filter((b) => !isTestName(b.client_name));
  const quotedIds = new Set((bids7d.data ?? []).map((b: { brief_id: string }) => b.brief_id));
  const quiet = realBriefs
    .filter((b) => getMarket(b.country_code) && !quotedIds.has(b.id) && now - new Date(b.created_at).getTime() > 2 * DAY)
    .map((b) => ({ id: b.id, where: b.job_location_query, hours: hoursSince(b.created_at) ?? 0 }));
  const handMatch7d = realBriefs.filter((b) => !getMarket(b.country_code)).length;

  const realPilots = (pilots7d.data ?? []).filter((p) => !isTestName(p.business_name));
  const reported = new Set((reports.data ?? []).map((r: { admin_user_id: string }) => r.admin_user_id));
  const handled = posted14d.data ?? [];
  const workers: WorkerDay[] = ((people.data ?? []) as WorkerPerson[]).map((w) => {
    const mine = handled.filter((l) => l.handled_by === w.id);
    const recent = mine.filter((l) => l.handled_at && l.handled_at >= since24);
    return {
      id: w.id,
      name: w.name,
      posted: recent.filter((l) => l.status === "posted").length,
      skipped: recent.filter((l) => l.status === "skipped").length,
      followupsChecked: mine.filter((l) => l.followup_at && l.followup_at >= since24).length,
      followupsOverdue: mine.filter((l) => l.status === "posted" && isFollowupDue(l, now)).length,
      reportYesterday: reported.has(w.id),
      lastLogin: w.last_login_at,
    };
  });

  const waiting = waitingLeads.data ?? [];
  return {
    at: new Date().toISOString(),
    workerAi: {
      enabled: Boolean(workerSetting?.enabled),
      lastRunAt: workerSetting?.last_run_at ?? null,
      failedSteps,
      brokenPages: pages.filter((p) => !p.ok).map((p) => `${p.path} (${p.status ?? p.error ?? "no answer"})`),
      slowPages: pages.filter((p) => p.ok && p.slow).map((p) => `${p.path} ${Math.round(p.ms / 1000)}s`),
    },
    radar: {
      lastScanAt: lastScan.data?.started_at ?? null,
      waiting: waiting.length,
      oldestWaitingHours: waiting.length ? hoursSince(waiting[0].found_at) : null,
      sourcesOff: ((lastScan.data?.notes as string | null) ?? "")
        .split("\n")
        .filter((n) => /^(Reddit|Bluesky) skipped/.test(n)),
    },
    jobs: {
      new24h: realBriefs.filter((b) => b.created_at >= since24).length,
      quiet,
      handMatch7d,
    },
    pilots: {
      new24h: realPilots
        .filter((p) => p.created_at >= since24)
        .map((p) => ({ name: p.business_name, licence: p.regulator_license_id, insured: p.has_commercial_insurance })),
    },
    disputes: {
      awaitingReview: (disputes.data ?? []).filter((d) => d.status === "awaiting_review").length,
      appealed: (disputes.data ?? []).filter((d) => d.status === "appealed").length,
    },
    domains: { needsPerson: (domains.data ?? []).map((d) => `${d.domain} (${d.status === "listed" ? "blacklisted" : "check this"})`) },
    workers,
    week: {
      jobs: realBriefs.length,
      quotes: (bids7d.data ?? []).length,
      pilots: realPilots.length,
      creditsBought: (credits7d.data ?? []).reduce((sum, r: { delta: number }) => sum + r.delta, 0),
      claims: (claims7d.data ?? []).length,
    },
  };
}

/** Turns the facts into findings. Each key is one problem; it stays open until fixed or resolved by a person. */
export function findingsFromFacts(facts: ManagerFacts): FindingInput[] {
  const out: FindingInput[] = [];
  const yesterday = yesterdayUk();
  const ai = facts.workerAi;

  if (!ai.enabled) {
    out.push({ key: "worker_ai:off", severity: "info", about: "worker_ai", title: "The Worker AI is switched off", body: "Automatic job rescue, domain checks, site checks and search engine pings are not running." });
  } else if (!ai.lastRunAt || Date.now() - new Date(ai.lastRunAt).getTime() > 26 * HOUR) {
    out.push({ key: "worker_ai:not_run", severity: "urgent", about: "worker_ai", title: "The Worker AI did not run in the last day", body: "Its daily schedule may have stopped. Press Run now on the AI agents page and tell the Owner if it fails." });
  }
  for (const step of ai.failedSteps) {
    const kind = step.split(":")[0];
    out.push({ key: `worker_ai:failed:${kind}`, severity: "warn", about: "worker_ai", title: `A Worker AI step failed: ${kind.replace("_", " ")}`, body: step });
  }
  for (const page of ai.brokenPages) {
    const path = page.split(" ")[0];
    out.push({ key: `site:down:${path}`, severity: "urgent", about: "site", title: `A page on the site is not working: ${path}`, body: `The Worker AI could not open ${absoluteUrl(path)}: ${page}.` });
  }
  if (ai.slowPages.length) {
    out.push({ key: "site:slow", severity: "info", about: "site", title: "Some pages are slow", body: ai.slowPages.join(", ") });
  }
  if (!facts.radar.lastScanAt || Date.now() - new Date(facts.radar.lastScanAt).getTime() > 26 * HOUR) {
    out.push({ key: "site:radar_scan", severity: "warn", about: "site", title: "The Job Radar has not scanned in over a day", body: "Its daily scan may have failed. Open Job Radar and press Scan now." });
  }

  if (facts.radar.sourcesOff.some((n) => n.startsWith("Bluesky"))) {
    out.push({
      key: "site:radar_bluesky_login",
      severity: "info",
      about: "site",
      title: "Job Radar is not searching Bluesky",
      body: "Bluesky's search needs a sign-in, so the radar only reads Google Alerts. The owner can make a free Bluesky account and app password and add BLUESKY_HANDLE and BLUESKY_APP_PASSWORD in Vercel.",
    });
  }

  for (const job of facts.jobs.quiet) {
    out.push({ key: `business:quiet:${job.id}`, severity: "warn", about: "business", title: `No quote after ${Math.round(job.hours / 24)} days: job in ${job.where}`, body: "Job rescue has run or is queued. A Manager should contact pilots near this job by hand, or tell the client honestly." });
  }
  if (facts.jobs.handMatch7d) {
    out.push({ key: "business:hand_match", severity: "warn", about: "business", title: `${facts.jobs.handMatch7d} job(s) from outside our countries this week need hand-matching`, body: "They get no automatic pilot emails. Check them on the Dispatch page." });
  }
  if (facts.pilots.new24h.length) {
    out.push({
      key: `business:new_pilots:${yesterday.date}`,
      severity: "info",
      about: "business",
      title: `${facts.pilots.new24h.length} new pilot(s) to check for licence and insurance`,
      body: facts.pilots.new24h.map((p) => `${p.name}: licence ${p.licence || "none given"}, ${p.insured ? "says insured" : "insurance not confirmed"}`).join("\n"),
    });
  }
  if (facts.disputes.awaitingReview) {
    out.push({ key: "business:disputes_review", severity: "warn", about: "business", title: `${facts.disputes.awaitingReview} dispute verdict(s) waiting for a Manager`, body: "The AI has drafted verdicts. A Manager must approve or change them in the Dispute Lab." });
  }
  if (facts.disputes.appealed) {
    out.push({ key: "business:appeals", severity: "warn", about: "business", title: `${facts.disputes.appealed} appeal(s) waiting`, body: "Decide appeals within 7 days." });
  }
  if (facts.domains.needsPerson.length) {
    out.push({ key: "human:domains", severity: "warn", about: "human", title: "Sending domains need a worker", body: `Test and retire if really blacklisted: ${facts.domains.needsPerson.join(", ")}.` });
  }

  for (const w of facts.workers) {
    if (yesterday.workday && !w.reportYesterday) {
      out.push({ key: `human:no_report:${w.id}:${yesterday.date}`, severity: "warn", about: "human", assignedTo: w.id, title: `${w.name} did not send a daily report for ${yesterday.date}`, body: "Send it on the Daily report page (Ask the manager)." });
    }
    if (w.followupsOverdue > 5) {
      out.push({ key: `human:followups:${w.id}`, severity: "warn", about: "human", assignedTo: w.id, title: `${w.name} has ${w.followupsOverdue} follow-ups waiting`, body: "Answer follow-ups before new replies: a fast answer is what turns a comment into a job." });
    }
    if (yesterday.workday && w.posted === 0 && facts.radar.waiting > 10) {
      out.push({ key: `human:idle:${w.id}`, severity: "warn", about: "human", assignedTo: w.id, title: `${w.name} posted no radar replies in the last day`, body: `${facts.radar.waiting} posts are waiting in Job Radar.` });
    }
  }
  return out;
}

/** Spot-checks a few links to comments workers say they posted. Only a clear "gone" counts as a problem. */
async function spotCheckLinks(supabase: SupabaseClient, log: RunLog): Promise<FindingInput[]> {
  const { data } = await supabase
    .from("radar_leads")
    .select("id, handled_by, reply_url, title")
    .eq("status", "posted")
    .gte("handled_at", new Date(Date.now() - DAY).toISOString())
    .limit(200);
  const rows = (data ?? []) as { id: string; handled_by: string | null; reply_url: string | null; title: string | null }[];
  if (rows.length === 0) return [];
  const sample = rows.sort(() => Math.random() - 0.5).slice(0, 5);
  const out: FindingInput[] = [];
  let opened = 0;
  for (const row of sample) {
    const assignedTo = row.handled_by && row.handled_by !== "lord" ? row.handled_by : null;
    if (!row.reply_url) {
      out.push({ key: `human:link:${row.id}`, severity: "info", about: "human", assignedTo, title: "A reply was marked posted without its link", body: `Post: ${row.title ?? row.id}. Paste the link to your comment so the work can be checked.` });
      continue;
    }
    try {
      const response = await fetch(row.reply_url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(10_000), headers: { "User-Agent": `${SITE.name} link check` } });
      if (response.status === 404 || response.status === 410) {
        out.push({ key: `human:link:${row.id}`, severity: "warn", about: "human", assignedTo, title: "A posted comment link does not open", body: `${row.reply_url} answered ${response.status}. The comment may have been removed by the group or never posted.` });
      } else opened += 1;
    } catch {
      // Many social sites block automated checks; that is not the worker's fault.
    }
  }
  await log.add("link_check", "done", `Spot-checked ${sample.length} posted comment link(s); ${opened} opened, ${out.length} need a look.`);
  return out;
}

function plainBriefing(facts: ManagerFacts, findings: FindingInput[]): string {
  const urgent = findings.filter((f) => f.severity === "urgent");
  const lines = [
    urgent.length ? `${urgent.length} urgent problem(s) need you.` : "Nothing urgent today.",
    "",
    `Jobs in the last day: ${facts.jobs.new24h}. Jobs without a quote after 2 days: ${facts.jobs.quiet.length}.`,
    `This week: ${facts.week.jobs} jobs, ${facts.week.quotes} quotes, ${facts.week.pilots} new pilots, ${facts.week.claims} profiles claimed, ${facts.week.creditsBought} credits bought.`,
    `Worker AI: ${facts.workerAi.enabled ? (facts.workerAi.failedSteps.length ? `${facts.workerAi.failedSteps.length} step(s) failed` : "ran without problems") : "switched off"}.`,
    ...facts.workers.map((w) => `${w.name}: ${w.posted} replies posted, ${w.followupsChecked} follow-ups checked, report ${w.reportYesterday ? "sent" : "missing"}.`),
    "",
    ...findings.map((f) => `- [${f.severity}] ${f.title}`),
  ];
  return lines.join("\n");
}

async function writeBriefing(facts: ManagerFacts, findings: FindingInput[]): Promise<string> {
  const written = await askClaude({
    system: `You are the Manager AI of ${SITE.name}, a drone pilot marketplace. You write the owner's daily briefing. The owner is not technical and reads on a phone. Write in plain British English, short sentences, no jargon, no emoji, no markdown headings. Under 220 words.

Structure:
1. One sentence on how things are overall.
2. "Needs you:" only things the owner must decide or do (money, people, legal, urgent breakages). Say "Nothing" if none.
3. "Handled or in hand:" what the Worker AI did and what is assigned to managers or workers.
4. "Team:" one line per human worker with their numbers and whether they look on track.
5. "This week:" the weekly numbers in one line.

Only use facts given. Never invent numbers. If a number is zero, say so plainly.`,
    messages: [{ role: "user", content: `<facts>\n${JSON.stringify(facts, null, 1)}\n</facts>\n<findings>\n${JSON.stringify(findings, null, 1)}\n</findings>` }],
    maxTokens: 2000,
  });
  return written ?? plainBriefing(facts, findings);
}

export interface ManagerResult {
  ran: boolean;
  reason?: string;
  runId?: string;
  opened: number;
  closed: number;
  urgent: number;
}

export async function runManagerAgent(supabase: SupabaseClient, trigger: string): Promise<ManagerResult> {
  setActor({ type: "system", name: "Manager AI" });
  const setting = await getSetting(supabase, "manager");
  if (!setting?.enabled) return { ran: false, reason: "The Manager AI is switched off.", opened: 0, closed: 0, urgent: 0 };
  const log = new RunLog(supabase, "manager");
  await log.add("run", "done", `Started (${trigger}).`);

  let facts: ManagerFacts;
  try {
    facts = await gatherFacts(supabase);
  } catch (err) {
    await log.add("run", "failed", `Could not read the site's data: ${err instanceof Error ? err.message : "error"}`);
    return { ran: true, runId: log.runId, opened: 0, closed: 0, urgent: 0 };
  }

  const findings = [...findingsFromFacts(facts), ...(await spotCheckLinks(supabase, log).catch(() => []))];
  let opened = 0;
  for (const finding of findings) if (await openFinding(supabase, finding)) opened += 1;
  // Problems this run checks for that have gone away are closed. Human-only checks
  // (links, reports) stay open until a person resolves them.
  const closed = await closeMissingFindings(
    supabase,
    ["worker_ai:", "site:", "business:quiet:", "business:hand_match", "business:disputes_review", "business:appeals", "human:domains", "human:followups:", "human:idle:"],
    new Set(findings.map((f) => f.key)),
  );
  await log.add("findings", "done", `${findings.length} problem(s) seen, ${opened} new, ${closed} fixed and closed.`);

  const body = await writeBriefing(facts, findings);
  await supabase.from("agent_briefings").insert({ body, stats: facts });
  await log.add("briefing", "done", "Wrote the daily briefing for the Owner.");

  const urgent = findings.filter((f) => f.severity === "urgent");
  const monday = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short" }).format(new Date()) === "Mon";
  if (urgent.length || monday) {
    const email = adminNotificationEmail(
      urgent.length ? `${SITE.name}: ${urgent.length} urgent problem(s)` : `${SITE.name}: weekly briefing`,
      [...body.split("\n").filter(Boolean), `Open the AI agents page: ${absoluteUrl("/admin/agents")}`],
    );
    if (email) {
      const sent = await sendEmail(email);
      await log.add("email", sent.ok ? "done" : "failed", sent.ok ? "Emailed the briefing to the Owner." : "Could not email the briefing.");
    } else {
      await log.add("email", "skipped", "No owner email set (ADMIN_NOTIFY_EMAIL), so the briefing is only on the AI agents page.");
    }
  }

  await saveState(supabase, "manager", { ...(setting.state ?? {}), lastRun: { at: new Date().toISOString(), trigger, runId: log.runId } });
  await log.add("run", "done", `Finished. ${AGENT_LABELS.manager} opened ${opened} and closed ${closed} finding(s).`);
  return { ran: true, runId: log.runId, opened, closed, urgent: urgent.length };
}
