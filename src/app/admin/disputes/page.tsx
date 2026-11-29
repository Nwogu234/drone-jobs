import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { formatDay } from "@/components/dispute/CaseParts";
import { CATEGORY_SHORT, OUTCOME_LABELS } from "@/config/disputes";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { sweepOverdue, type Dispute } from "@/lib/disputes";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const metadata: Metadata = { title: "Dispute Lab · Admin", robots: { index: false, follow: false } };

const STATUS_LABELS: Record<Dispute["status"], string> = {
  draft: "Being written",
  awaiting_response: "Waiting for defence",
  awaiting_info: "Waiting for answers",
  awaiting_review: "Needs your decision",
  appealed: "Appeal to review",
  decided: "Decided",
  withdrawn: "Withdrawn",
};

const STATUS_TONE: Record<Dispute["status"], string> = {
  draft: "border-slate-700 text-slate-400",
  awaiting_response: "border-brand-400/40 text-brand-200",
  awaiting_info: "border-brand-400/40 text-brand-200",
  awaiting_review: "border-amber-400/50 bg-amber-400/10 text-amber-200",
  appealed: "border-amber-400/50 bg-amber-400/10 text-amber-200",
  decided: "border-emerald-500/40 text-emerald-200",
  withdrawn: "border-slate-700 text-slate-500",
};

export default async function AdminDisputes() {
  if (!isAdminAuthenticated()) redirect("/admin");
  let loadError: string | null = null;
  let disputes: Dispute[] = [];
  let pendingOpinions = 0;
  try {
    await sweepOverdue(2);
    const supabase = getServiceClient();
    const [list, opinions] = await Promise.all([
      supabase.from("disputes").select("*").order("updated_at", { ascending: false }).limit(300),
      supabase.from("dispute_opinions").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]);
    if (list.error) loadError = list.error.message;
    disputes = (list.data ?? []) as Dispute[];
    pendingOpinions = opinions.count ?? 0;
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load disputes.";
  }

  const order: Dispute["status"][] = ["appealed", "awaiting_review", "awaiting_info", "awaiting_response", "draft", "decided", "withdrawn"];
  disputes.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  const needs = disputes.filter((d) => d.status === "awaiting_review" || d.status === "appealed").length;

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">Admin</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white">Dispute Lab</h1>
          <p className="mt-1 text-sm text-slate-400">
            {needs} case{needs === 1 ? "" : "s"} need a decision · {pendingOpinions} public opinion{pendingOpinions === 1 ? "" : "s"} to check
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin" className="btn-secondary !px-4 !py-2">Dashboard</Link>
          <Link href="/dispute-lab/cases" className="btn-secondary !px-4 !py-2">Public gallery</Link>
        </div>
      </div>

      {loadError && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          Could not load disputes: {loadError}. If this says a table does not exist, run supabase/dispute-lab.sql in the Supabase SQL editor.
        </p>
      )}

      {disputes.length === 0 && !loadError ? (
        <p className="card mt-8 p-6 text-slate-400">No disputes yet.</p>
      ) : (
        <ul className="mt-8 space-y-3">
          {disputes.map((d) => (
            <li key={d.id}>
              <Link href={`/admin/disputes/${d.id}`} className="card flex flex-col gap-2 p-4 hover:border-brand-400/50 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-white">
                    <span className="readout mr-2 text-xs text-slate-400">{d.reference}</span>
                    {CATEGORY_SHORT[d.category] ?? d.category} · raised by the {d.claimant_role}
                  </p>
                  <p className="text-sm text-slate-400">
                    Updated {formatDay(d.updated_at)}
                    {d.status === "awaiting_response" && d.response_due_at ? ` · reply due ${formatDay(d.response_due_at)}` : ""}
                    {d.status === "awaiting_info" && d.info_due_at ? ` · answers due ${formatDay(d.info_due_at)}` : ""}
                    {d.ai_draft && d.status === "awaiting_review" ? ` · AI recommends: ${OUTCOME_LABELS[d.ai_draft.outcome]}` : ""}
                    {d.published_at ? " · in public gallery" : ""}
                  </p>
                </div>
                <span className={`badge shrink-0 ${STATUS_TONE[d.status]}`}>{STATUS_LABELS[d.status]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
