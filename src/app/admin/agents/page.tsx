import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { AGENT_LABELS, type AgentName } from "@/config/agents";
import { can, getAdminSession, homePathFor } from "@/lib/admin-auth";
import { REPORT_FIELDS } from "@/lib/agents/assistant";
import { hasAgentAi } from "@/lib/agents/claude";
import type { AgentAction, AgentFinding, AgentSetting } from "@/lib/agents/store";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI agents",
  robots: { index: false, follow: false },
};

const MESSAGES: Record<string, string> = {
  "ran-worker": "The Worker AI has finished its run. See what it did below.",
  "ran-manager": "The Manager AI has finished. Its new briefing and findings are below.",
  on: "Switched on.",
  off: "Switched off. It will not run until someone switches it back on.",
  resolved: "Marked as resolved.",
};

const ERRORS: Record<string, string> = {
  "too-many": "That agent has been run by hand a lot in the last hour. Wait a little and try again.",
  off: "That agent is switched off. Switch it on first.",
  "owner-only": "Only the Owner can switch the agents on or off.",
  setup: "Something went wrong. Check the agent tables are set up in Supabase (supabase/ai-agents.sql).",
};

const WHAT_THEY_DO: Record<AgentName, string[]> = {
  worker: [
    "Opens the main pages every day and checks they work and load fast",
    "Checks every cold-email domain against the blacklists",
    "Tells Google and Bing about new pages when the site changes",
    "Finds pilots for jobs that went a day without a quote (job rescue, up to 3 jobs a day)",
  ],
  manager: [
    "Checks the Worker AI ran and whether anything failed",
    "Checks each human worker: replies posted, follow-ups, daily report, and spot-checks posted links",
    "Flags jobs without quotes, hand-match jobs, disputes waiting and new pilots to check",
    "Answers workers' questions and reviews their daily reports",
    "Writes your briefing, and emails you when something is urgent and every Monday",
  ],
};

const SCHEDULE: Record<AgentName, string> = {
  worker: "Every day at 6 AM UK time",
  manager: "Every day at 7:30 AM UK time",
};

const SEVERITY_STYLE: Record<string, string> = {
  urgent: "border-red-500/50 bg-red-500/10 text-red-200",
  warn: "border-amber-400/50 bg-amber-400/10 text-amber-200",
  info: "border-slate-600 bg-slate-800 text-slate-300",
};

const ABOUT_LABEL: Record<string, string> = {
  worker_ai: "Worker AI",
  human: "Human team",
  site: "Website",
  business: "Business",
};

function when(value: string | null): string {
  if (!value) return "never";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(
    new Date(value),
  );
}

interface Briefing {
  id: string;
  created_at: string;
  body: string;
}

interface Report {
  id: string;
  author: string;
  report_date: string;
  verdict: string | null;
  review: string | null;
  counted: { posted?: number; followupsChecked?: number } | null;
  answers: Record<string, string>;
}

export default async function AgentsPage({ searchParams }: { searchParams?: { done?: string; error?: string } }) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  if (!can(session, "agents")) redirect(homePathFor(session.role));
  const owner = can(session, "agentSwitch");

  let settings: AgentSetting[] = [];
  let findings: AgentFinding[] = [];
  let actions: AgentAction[] = [];
  let briefing: Briefing | null = null;
  let reports: Report[] = [];
  let loadError: string | null = null;
  try {
    const supabase = getServiceClient();
    const [s, f, a, b, r] = await Promise.all([
      supabase.from("agent_settings").select("*"),
      supabase.from("agent_findings").select("*").eq("status", "open").order("created_at", { ascending: false }).limit(100),
      supabase.from("agent_actions").select("*").order("created_at", { ascending: false }).limit(80),
      supabase.from("agent_briefings").select("id, created_at, body").order("created_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("worker_reports").select("*").order("report_date", { ascending: false }).order("created_at", { ascending: false }).limit(20),
    ]);
    if (s.error) loadError = s.error.message;
    settings = (s.data ?? []) as AgentSetting[];
    findings = (f.data ?? []) as AgentFinding[];
    actions = (a.data ?? []) as AgentAction[];
    briefing = (b.data as Briefing | null) ?? null;
    reports = (r.data ?? []) as Report[];
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Could not load";
  }
  const order: Record<string, number> = { urgent: 0, warn: 1, info: 2 };
  findings.sort((x, y) => order[x.severity] - order[y.severity]);
  const message = searchParams?.done ? MESSAGES[searchParams.done] : undefined;
  const error = searchParams?.error ? ERRORS[searchParams.error] : undefined;

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="agents" title="AI agents" />
      <p className="mt-3 max-w-3xl text-sm text-slate-400">
        The Worker AI does the jobs that can run by themselves. The Manager AI checks the Worker AI and the human team every
        day, coaches the workers, and writes this briefing. People make every final decision: the agents never spend money,
        give credits, delete anything or punish anyone.
      </p>

      {message && (
        <p role="status" className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          {message}
        </p>
      )}
      {(error || loadError) && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error ?? `The agent tables could not be read (${loadError}). Run supabase/ai-agents.sql in the Supabase SQL editor.`}
        </p>
      )}
      {!hasAgentAi() && (
        <p className="mt-6 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          ANTHROPIC_API_KEY is not set, so the Manager AI writes plain briefings and cannot answer workers&apos; questions.
        </p>
      )}

      <section className="mt-10">
        <h2 className="section-title">Today&apos;s briefing</h2>
        <div className="card mt-5 p-5">
          {briefing ? (
            <>
              <p className="text-xs text-slate-500">Written {when(briefing.created_at)}</p>
              <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-200">{briefing.body}</div>
            </>
          ) : (
            <p className="text-sm text-slate-400">No briefing yet. It appears after the Manager AI&apos;s first run.</p>
          )}
        </div>
      </section>

      <section id="findings" className="mt-12 scroll-mt-6">
        <h2 className="section-title">Needs a person ({findings.length})</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-400">
          Problems the Manager AI found. It closes them itself when they are fixed; press Resolved when you have dealt with one.
        </p>
        <div className="mt-5 space-y-3">
          {findings.map((f) => (
            <article key={f.id} className="card flex flex-wrap items-start justify-between gap-4 p-4">
              <div className="max-w-3xl">
                <p className="flex flex-wrap gap-2">
                  <span className={`badge ${SEVERITY_STYLE[f.severity]}`}>{f.severity === "warn" ? "check" : f.severity}</span>
                  <span className="badge border-slate-700 text-slate-400">{ABOUT_LABEL[f.about]}</span>
                </p>
                <h3 className="mt-2 font-semibold text-white">{f.title}</h3>
                {f.body && <p className="mt-1 whitespace-pre-line text-sm text-slate-400">{f.body}</p>}
                <p className="mt-1 text-xs text-slate-500">Since {when(f.created_at)}</p>
              </div>
              <form method="post" action="/api/admin/agents">
                <input type="hidden" name="action" value="resolve" />
                <input type="hidden" name="id" value={f.id} />
                <button type="submit" className="btn-secondary !px-3 !py-2">
                  Resolved
                </button>
              </form>
            </article>
          ))}
          {findings.length === 0 && <p className="card p-5 text-sm text-slate-400">Nothing open.</p>}
        </div>
      </section>

      <section className="mt-12 grid gap-5 lg:grid-cols-2">
        {(["worker", "manager"] as AgentName[]).map((name) => {
          const setting = settings.find((s) => s.agent === name);
          const enabled = setting?.enabled ?? false;
          return (
            <div key={name} className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-white">{AGENT_LABELS[name]}</h2>
                <span
                  className={`badge ${enabled ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-red-500/40 bg-red-500/10 text-red-200"}`}
                >
                  {enabled ? "On" : "Off"}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-400">
                {SCHEDULE[name]}. Last run: {when(setting?.last_run_at ?? null)}.
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-300">
                {WHAT_THEY_DO[name].map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <form method="post" action="/api/admin/agents">
                  <input type="hidden" name="action" value="run" />
                  <input type="hidden" name="agent" value={name} />
                  <button type="submit" className="btn-primary !px-4 !py-2" disabled={!enabled}>
                    Run now
                  </button>
                </form>
                {owner && (
                  <form method="post" action="/api/admin/agents">
                    <input type="hidden" name="action" value="switch" />
                    <input type="hidden" name="agent" value={name} />
                    <input type="hidden" name="enabled" value={enabled ? "0" : "1"} />
                    <button type="submit" className="btn-secondary !px-4 !py-2">
                      {enabled ? "Switch off" : "Switch on"}
                    </button>
                  </form>
                )}
              </div>
              <p className="mt-2 text-xs text-slate-500">A run can take a few minutes. Keep the page open.</p>
            </div>
          );
        })}
      </section>

      <section className="mt-12">
        <h2 className="section-title">Workers&apos; daily reports</h2>
        <div className="mt-5 space-y-3">
          {reports.map((r) => (
            <details key={r.id} className="card p-4">
              <summary className="cursor-pointer">
                <span className="font-semibold text-white">{r.author}</span>{" "}
                <span className="text-sm text-slate-400">{r.report_date}</span>{" "}
                <span
                  className={`badge ml-2 ${r.verdict === "ok" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : r.verdict === "problem" ? SEVERITY_STYLE.urgent : SEVERITY_STYLE.warn}`}
                >
                  {r.verdict === "ok" ? "Looks right" : r.verdict === "problem" ? "Problem" : "Check"}
                </span>
                {r.review && <p className="mt-2 text-sm text-slate-300">Manager AI: {r.review}</p>}
              </summary>
              <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
                <div className="text-slate-400">Counted by Job Radar</div>
                <div className="text-slate-200">
                  {r.counted?.posted ?? 0} replies, {r.counted?.followupsChecked ?? 0} follow-ups
                </div>
                {Object.entries(r.answers ?? {}).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-slate-400">{REPORT_FIELDS.find((f) => f.key === k)?.label ?? k}</dt>
                    <dd className="whitespace-pre-line text-slate-200">{v}</dd>
                  </div>
                ))}
              </dl>
            </details>
          ))}
          {reports.length === 0 && <p className="card p-5 text-sm text-slate-400">No reports yet.</p>}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="section-title">What the agents did</h2>
        <div className="card mt-5 overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">When</th>
                <th className="px-4 py-3 font-semibold">Agent</th>
                <th className="px-4 py-3 font-semibold">Step</th>
                <th className="px-4 py-3 font-semibold">What happened</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {actions.map((a) => (
                <tr key={a.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-2 text-slate-400">{when(a.created_at)}</td>
                  <td className="px-4 py-2 text-slate-300">{AGENT_LABELS[a.agent]}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`badge ${a.status === "failed" ? SEVERITY_STYLE.urgent : a.status === "skipped" ? SEVERITY_STYLE.info : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"}`}
                    >
                      {a.kind.replace("_", " ")}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-slate-200">{a.summary}</td>
                </tr>
              ))}
              {actions.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-4 text-slate-400">
                    Nothing yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
