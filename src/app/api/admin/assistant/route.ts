import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { REPORT_FIELDS, type ReportAnswers, answerQuestion, submitReport } from "@/lib/agents/assistant";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function back(request: Request, query: string) {
  return NextResponse.redirect(new URL(`/admin/assistant${query}`, request.url), 303);
}

/** Ask the Manager AI a question, or send the daily report. Every admin role except the AI Worker. */
export async function POST(request: Request) {
  const session = await requireAdmin("assistant");
  if (!session) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const action = String(form?.get("action") ?? "");
  const supabase = getServiceClient();
  try {
    if (action === "ask") {
      const question = String(form?.get("question") ?? "").trim();
      if (question) await answerQuestion(supabase, session, question);
      return back(request, "#latest");
    }
    if (action === "report") {
      const answers: ReportAnswers = {};
      for (const field of REPORT_FIELDS) {
        const value = String(form?.get(field.key) ?? "").trim().slice(0, 2000);
        if (value) answers[field.key] = value;
      }
      const day = String(form?.get("day") ?? "today");
      const date =
        day === "yesterday"
          ? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(Date.now() - 86_400_000))
          : undefined;
      const result = await submitReport(supabase, session, answers, date);
      if ("error" in result) return back(request, "?error=report#report");
      return back(request, `?done=report-${result.verdict}#report`);
    }
  } catch (err) {
    console.error("[assistant] failed", err);
    return back(request, "?error=setup");
  }
  return back(request, "");
}
