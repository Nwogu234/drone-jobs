import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { ASSISTANT_DAILY_LIMIT } from "@/config/agents";
import { can, getAdminSession, homePathFor } from "@/lib/admin-auth";
import { REPORT_FIELDS, authorKey, countToday, loadConversation } from "@/lib/agents/assistant";
import { type AgentFinding, openFindings } from "@/lib/agents/store";
import type { AssistantMessage } from "@/lib/agents/assistant";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ask the manager",
  robots: { index: false, follow: false },
};

const VERDICT: Record<string, { text: string; style: string }> = {
  "report-ok": { text: "Report sent. The Manager AI says it looks right.", style: "border-emerald-500/40 bg-emerald-500/10 text-emerald-100" },
  "report-check": { text: "Report sent. The Manager AI has one thing for you to check, shown below.", style: "border-amber-400/40 bg-amber-400/10 text-amber-100" },
  "report-problem": { text: "Report sent. The Manager AI has passed it to your manager to look at, see below.", style: "border-red-500/40 bg-red-500/10 text-red-100" },
};

const STARTERS = [
  "What should I do first today?",
  "How do I get the link to my comment?",
  "A group admin told me to stop posting links. What now?",
  "Someone asked how much a roof survey costs. What do I say?",
];

interface TodayReport {
  verdict: string | null;
  review: string | null;
  report_date: string;
}

export default async function AssistantPage({ searchParams }: { searchParams?: { done?: string; error?: string } }) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  if (!can(session, "assistant")) redirect(homePathFor(session.role));

  let messages: AssistantMessage[] = [];
  let findings: AgentFinding[] = [];
  let today = { date: "", posted: 0, skipped: 0, followupsChecked: 0, followupsDue: 0 };
  let report: TodayReport | null = null;
  let setupError = false;
  try {
    const supabase = getServiceClient();
    const who = authorKey(session);
    [messages, findings, today] = await Promise.all([
      loadConversation(supabase, session, 40),
      session.userId ? openFindings(supabase, session.userId) : Promise.resolve([]),
      countToday(supabase, who),
    ]);
    if (session.userId) {
      const { data } = await supabase
        .from("worker_reports")
        .select("verdict, review, report_date")
        .eq("admin_user_id", session.userId)
        .order("report_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      report = (data as TodayReport | null) ?? null;
    }
  } catch {
    setupError = true;
  }
  const done = searchParams?.done ? VERDICT[searchParams.done] : undefined;

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="assistant" title="Ask the manager" />
      <p className="mt-3 max-w-3xl text-sm text-slate-400">
        The Manager AI knows the whole handbook and your numbers for today. Ask it anything about your work, any time. For
        money, complaints or anything serious, it will tell you to contact your human manager.
      </p>
      {(setupError || searchParams?.error) && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          Something went wrong. Try again, and tell your manager if it keeps happening.
        </p>
      )}

      <section className="mt-8 grid gap-4 sm:grid-cols-4">
        {[
          { label: "Replies posted today", value: today.posted },
          { label: "Posts skipped today", value: today.skipped },
          { label: "Follow-ups checked today", value: today.followupsChecked },
          { label: "Follow-ups waiting", value: today.followupsDue },
        ].map((stat) => (
          <div key={stat.label} className="card p-4">
            <p className="text-2xl font-bold text-white">{stat.value}</p>
            <p className="text-xs text-slate-400">{stat.label}</p>
          </div>
        ))}
      </section>

      {findings.length > 0 && (
        <section className="mt-8">
          <h2 className="section-title">From the Manager AI</h2>
          <div className="mt-4 space-y-3">
            {findings.map((f) => (
              <div key={f.id} className="card border-amber-400/40 p-4">
                <p className="font-semibold text-white">{f.title}</p>
                {f.body && <p className="mt-1 whitespace-pre-line text-sm text-slate-300">{f.body}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-10">
        <h2 className="section-title">Questions</h2>
        <div className="card mt-4 space-y-4 p-5">
          {messages.length === 0 && (
            <div className="text-sm text-slate-400">
              <p>Try asking:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {STARTERS.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          {messages.map((m, i) => (
            <div
              key={m.id}
              id={i === messages.length - 1 ? "latest" : undefined}
              className={`max-w-3xl rounded-xl px-4 py-3 text-sm ${m.role === "user" ? "ml-auto bg-brand-500/15 text-white" : "bg-slate-800/80 text-slate-100"}`}
            >
              <p className="mb-1 text-xs font-semibold text-slate-400">{m.role === "user" ? "You" : "Manager AI"}</p>
              <div className="whitespace-pre-line leading-relaxed">{m.content}</div>
            </div>
          ))}
          <form method="post" action="/api/admin/assistant" className="space-y-2 border-t border-slate-800 pt-4">
            <input type="hidden" name="action" value="ask" />
            <label htmlFor="question" className="label">
              Your question
            </label>
            <textarea id="question" name="question" rows={3} required maxLength={2000} className="input" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="submit" className="btn-primary !px-4 !py-2">
                Ask
              </button>
              <p className="text-xs text-slate-500">Up to {ASSISTANT_DAILY_LIMIT} questions a day. The answer takes a few seconds.</p>
            </div>
          </form>
        </div>
      </section>

      {session.userId && (
        <section id="report" className="mt-12 scroll-mt-6">
          <h2 className="section-title">Daily report</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            Send this at the end of every working day. The Manager AI checks it against what Job Radar counted and tells you
            straight away if something looks off.
          </p>
          {done && <p className={`mt-4 rounded-lg border px-4 py-3 text-sm ${done.style}`}>{done.text}</p>}
          {report?.review && (
            <p className="mt-4 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-200">
              <span className="font-semibold">Manager AI on your {report.report_date} report:</span> {report.review}
            </p>
          )}
          <form method="post" action="/api/admin/assistant" className="card mt-4 space-y-3 p-5">
            <input type="hidden" name="action" value="report" />
            <div>
              <label htmlFor="day" className="label">
                Which day
              </label>
              <select id="day" name="day" className="input" defaultValue="today">
                <option value="today">Today</option>
                <option value="yesterday">Yesterday (sending late)</option>
              </select>
            </div>
            {REPORT_FIELDS.map((field) => (
              <div key={field.key}>
                <label htmlFor={`r-${field.key}`} className="label">
                  {field.label}
                </label>
                {field.number ? (
                  <input
                    id={`r-${field.key}`}
                    name={field.key}
                    type="number"
                    min={0}
                    max={500}
                    className="input"
                    defaultValue={field.key === "replies" ? today.posted : field.key === "followups" ? today.followupsChecked : undefined}
                  />
                ) : (
                  <textarea id={`r-${field.key}`} name={field.key} rows={2} maxLength={2000} className="input" />
                )}
              </div>
            ))}
            <button type="submit" className="btn-primary !px-4 !py-2">
              Send report
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
