import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EvidenceList, RundownView, Statement, StatusTrack, formatDay } from "@/components/dispute/CaseParts";
import { DISPUTE_RULES, OUTCOME_LABELS, categoryLabel, outcomeHeadline } from "@/config/disputes";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { briefReference, countryName, serviceName } from "@/lib/brief-text";
import { hasDisputeAi } from "@/lib/dispute-ai";
import { activeStrikeCount, formatAmount, loadCase, type Strike } from "@/lib/disputes";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dispute · Admin", robots: { index: false, follow: false } };

const FLASH: Record<string, string> = {
  approved: "Decision approved. Both sides have been emailed.",
  rerun: "The AI has looked at the case again.",
  upheld: "Appeal closed. The decision stands and both sides have been emailed.",
  overturned: "Decision changed on appeal. Both sides have been emailed.",
  saved: "Public summary saved.",
  published: "Case published in the public gallery.",
  unpublished: "Case removed from the public gallery.",
  cannot_publish: "Not published. The case must be decided and have a summary.",
  kept: "Kept in the gallery. The side that asked has been emailed.",
  missing: "Not saved. Fill in the outcome, a summary of at least 20 characters, and any note asked for.",
  closed: "Case closed.",
  strike_removed: "Strike removed.",
  asked: "Questions sent. The case waits for the answers, then the AI reads it again.",
  info_closed: "Stopped waiting. The AI has read the case again with the answers so far.",
  no_question: "Not sent. Write at least one question.",
};

function VerdictFields({
  outcome,
  summary,
  remedy,
  strike,
  strikeReason,
}: {
  outcome?: string | null;
  summary?: string | null;
  remedy?: string | null;
  strike?: string | null;
  strikeReason?: string | null;
}) {
  return (
    <>
      <label className="label" htmlFor="v-outcome">Outcome</label>
      <select id="v-outcome" name="outcome" className="input" defaultValue={outcome ?? ""} required>
        <option value="" disabled>Choose</option>
        {Object.entries(OUTCOME_LABELS).map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
      <label className="label mt-4" htmlFor="v-summary">Decision, as both sides will read it</label>
      <textarea id="v-summary" name="summary" className="input min-h-[160px]" defaultValue={summary ?? ""} required minLength={20} />
      <label className="label mt-4" htmlFor="v-remedy">What should happen now, as both sides will read it</label>
      <textarea id="v-remedy" name="remedy" className="input min-h-[70px]" defaultValue={remedy ?? ""} />
      <div className="mt-4 grid gap-3 sm:grid-cols-[12rem_1fr]">
        <div>
          <label className="label" htmlFor="v-strike">Strike</label>
          <select id="v-strike" name="strike" className="input" defaultValue={strike ?? "none"}>
            <option value="none">No strike</option>
            <option value="pilot">Strike the pilot</option>
            <option value="client">Strike the client</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="v-strike-reason">Strike reason</label>
          <input id="v-strike-reason" name="strike_reason" className="input" defaultValue={strikeReason ?? ""} />
        </div>
      </div>
    </>
  );
}

export default async function AdminDispute({ params, searchParams }: { params: { id: string }; searchParams?: { done?: string } }) {
  if (!isAdminAuthenticated()) redirect("/admin");
  const bundle = await loadCase(params.id).catch(() => null);
  if (!bundle) {
    return <div className="container-page py-10 text-slate-300">Case not found. <Link href="/admin/disputes" className="text-brand-300 underline">Back</Link></div>;
  }
  const { dispute: d, brief, pilot, evidence } = bundle;
  const supabase = getServiceClient();
  const [pilotStrikes, clientStrikes, strikesRes, opinionsRes] = await Promise.all([
    activeStrikeCount({ pilotId: pilot.id }),
    activeStrikeCount({ clientEmail: brief.client_email }),
    supabase.from("strikes").select("*").eq("dispute_id", d.id).order("created_at"),
    supabase.from("dispute_opinions").select("id, body, created_at, status").eq("dispute_id", d.id).neq("status", "hidden").order("created_at", { ascending: false }),
  ]);
  const strikes = (strikesRes.data ?? []) as Strike[];
  const opinions = (opinionsRes.data ?? []) as { id: string; body: string; created_at: string; status: string }[];
  const draft = d.ai_draft;
  const other = d.claimant_role === "client" ? "pilot" : "client";
  const href = (id: string) => `/api/admin/disputes/${d.id}?evidence=${id}`;
  const submitted = evidence.filter((e) => e.submitted);
  const videos = submitted.filter((e) => e.mime_type.startsWith("video/"));
  const action = `/api/admin/disputes/${d.id}`;
  const flash = searchParams?.done ? FLASH[searchParams.done] : null;
  const roles = { claimant: d.claimant_role, respondent: other } as const;

  return (
    <div className="container-page max-w-4xl py-10">
      <Link href="/admin/disputes" className="text-sm text-brand-300">← All disputes</Link>
      <p className="eyebrow mt-4">Dispute {d.reference}</p>
      <h1 className="mt-2 text-2xl font-bold text-white">{categoryLabel(d.category)}</h1>
      <p className="mt-1 text-sm text-slate-400">
        Raised by the {d.claimant_role} · {formatAmount(d) ?? "no amount given"} · {serviceName(brief.service_slug)} in {brief.job_location_query}, {countryName(brief.country_code)} · job {briefReference(brief.id)}
      </p>
      <div className="mt-5"><StatusTrack status={d.status} /></div>

      {flash && <p role="status" className="mt-5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{flash}</p>}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="card p-4 text-sm">
          <p className="readout-label">Client</p>
          <p className="mt-1 font-semibold text-white">{brief.client_name}</p>
          <p className="text-slate-400">{brief.client_email}{brief.client_phone ? ` · ${brief.client_phone}` : ""}</p>
          <p className={`mt-1 ${clientStrikes ? "text-amber-300" : "text-slate-500"}`}>{clientStrikes} active strike{clientStrikes === 1 ? "" : "s"} of {DISPUTE_RULES.strikesToSuspend}</p>
        </div>
        <div className="card p-4 text-sm">
          <p className="readout-label">Pilot</p>
          <p className="mt-1 font-semibold text-white">{pilot.business_name}</p>
          <p className="text-slate-400">{pilot.contact_name} · {pilot.email}</p>
          <p className={`mt-1 ${pilotStrikes ? "text-amber-300" : "text-slate-500"}`}>
            {pilotStrikes} active strike{pilotStrikes === 1 ? "" : "s"} of {DISPUTE_RULES.strikesToSuspend}
            {(pilot as { suspended_at?: string | null }).suspended_at ? " · SUSPENDED" : ""}
          </p>
          {d.pilot_not_matched && <p className="mt-1 text-amber-300">We did not send this job to this pilot. Check they really worked together.</p>}
        </div>
      </div>

      {d.ai_error && (
        <p className="mt-5 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">AI problem: {d.ai_error}</p>
      )}

      {/* AI recommendation */}
      {draft && (
        <div className="card mt-6 overflow-hidden border-brand-400/30">
          <div className="panel-head">
            <span>AI recommendation · not final until you approve</span>
            <span className="text-slate-500">{draft.confidence}% sure</span>
          </div>
          <div className="space-y-3 p-5 text-sm text-slate-200">
            <p className="text-base font-semibold text-white">{outcomeHeadline(draft.outcome, d.claimant_role)}</p>
            <p>{draft.reasoning}</p>
            <ul className="space-y-2">
              {draft.findings.map((f, i) => (
                <li key={i} className="rounded-lg border border-slate-800 p-3">
                  <p className="font-medium text-white">{f.question}</p>
                  <p className="text-slate-300">{f.finding}</p>
                </li>
              ))}
            </ul>
            <p><span className="font-semibold">Remedy: </span>{draft.remedy}</p>
            {draft.note_for_admin && (
              <p className="rounded-lg border border-slate-700 p-3"><span className="font-semibold">Note for you only (not sent to either side): </span>{draft.note_for_admin}</p>
            )}
            <p><span className="font-semibold">Strike: </span>{draft.strike === "none" ? "None" : `${draft.strike}. ${draft.strike_reason}`}</p>
            {draft.red_flags.length > 0 && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-100">
                <p className="font-semibold">Red flags</p>
                <ul className="list-disc pl-5">{draft.red_flags.map((r, i) => <li key={i}>{r}</li>)}</ul>
              </div>
            )}
            {(draft.not_reviewed || videos.length > 0) && (
              <p className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-amber-100">
                Check before approving: {draft.not_reviewed || `${videos.length} video${videos.length === 1 ? "" : "s"} the AI could not watch.`}
              </p>
            )}
          </div>
        </div>
      )}

      {["awaiting_review", "appealed"].includes(d.status) && (
        <form method="post" action={action} className="mt-3">
          <input type="hidden" name="action" value="rerun" />
          <button className="btn-secondary !px-4 !py-2" disabled={!hasDisputeAi()}>
            {draft ? "Ask the AI again" : "Ask the AI for a recommendation"}
          </button>
          {!hasDisputeAi() && <span className="ml-3 text-sm text-slate-500">Add ANTHROPIC_API_KEY in Vercel to switch the AI on.</span>}
        </form>
      )}

      {d.status === "awaiting_info" && (
        <div className="card mt-6 border-brand-400/40 p-5 text-sm">
          <p className="font-semibold text-white">Waiting for answers to follow-up questions (round {d.info_round})</p>
          <p className="mt-1 text-slate-400">
            The sides have until {formatDay(d.info_due_at)}. When every question is answered, or the deadline passes, the AI reads the case again.
          </p>
          <form method="post" action={action} className="mt-3">
            <input type="hidden" name="action" value="info_close" />
            <button className="btn-secondary !px-4 !py-2">Stop waiting and send it to the AI now</button>
          </form>
        </div>
      )}

      {d.status === "awaiting_review" && (
        <details className="card mt-6 p-5 text-sm">
          <summary className="cursor-pointer font-semibold text-white">Ask the sides a question first</summary>
          <form method="post" action={action} className="mt-3">
            <input type="hidden" name="action" value="ask" />
            <p className="text-slate-400">
              Each side gets {DISPUTE_RULES.infoDays} days to answer and can upload more evidence. Leave a box empty to ask that side nothing.
            </p>
            <label className="label mt-3" htmlFor="q-claimant">Question for the {d.claimant_role} (who raised it)</label>
            <textarea id="q-claimant" name="q_claimant" className="input min-h-[70px]" maxLength={600} />
            <label className="label mt-3" htmlFor="q-respondent">Question for the {other}</label>
            <textarea id="q-respondent" name="q_respondent" className="input min-h-[70px]" maxLength={600} />
            <button className="btn-secondary mt-4 !px-4 !py-2">Send the questions</button>
          </form>
        </details>
      )}

      {/* Approve */}
      {d.status === "awaiting_review" && (
        <form method="post" action={action} className="card mt-6 p-5">
          <input type="hidden" name="action" value="approve" />
          <p className="font-semibold text-white">Your decision</p>
          <p className="mb-4 mt-1 text-sm text-slate-400">Start from the AI&apos;s recommendation and change anything you disagree with. Nothing is sent until you press the button.</p>
          <VerdictFields
            outcome={draft?.outcome}
            summary={draft ? `${draft.reasoning}` : ""}
            remedy={draft?.remedy}
            strike={draft?.strike}
            strikeReason={draft?.strike_reason}
          />
          <label className="label mt-4" htmlFor="v-public">Anonymous public summary (optional, publish later)</label>
          <textarea id="v-public" name="public_summary" className="input min-h-[100px]" defaultValue={d.public_summary ?? ""} />
          <button className="btn-primary mt-5 w-full sm:w-auto">Approve and email both sides</button>
        </form>
      )}

      {/* Appeal */}
      {d.status === "appealed" && (
        <div className="card mt-6 border-amber-400/40 p-5">
          <p className="font-semibold text-white">Appeal from the {d.appeal_party === "claimant" ? d.claimant_role : other} · {formatDay(d.appealed_at)}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-200">{d.appeal_text}</p>
          <p className="mt-3 text-sm text-slate-400">Current decision: {d.verdict_outcome ? OUTCOME_LABELS[d.verdict_outcome] : ""}. {d.verdict_summary}</p>

          <form method="post" action={action} className="mt-5 border-t border-slate-800 pt-5">
            <input type="hidden" name="action" value="appeal_uphold" />
            <label className="label" htmlFor="a-uphold">Keep the decision: your reason</label>
            <textarea id="a-uphold" name="appeal_note" className="input min-h-[80px]" required minLength={10} />
            <button className="btn-secondary mt-3">Keep the decision</button>
          </form>

          <form method="post" action={action} className="mt-6 border-t border-slate-800 pt-5">
            <input type="hidden" name="action" value="appeal_overturn" />
            <p className="mb-3 font-semibold text-white">Or change the decision</p>
            <VerdictFields outcome={d.verdict_outcome} summary={d.verdict_summary} remedy={d.verdict_remedy} strike={d.strike_party} />
            <label className="label mt-4" htmlFor="a-overturn">Why it changed</label>
            <textarea id="a-overturn" name="appeal_note" className="input min-h-[80px]" required minLength={10} />
            <button className="btn-amber mt-3">Change the decision and email both sides</button>
          </form>
        </div>
      )}

      {/* Decided */}
      {d.status === "decided" && d.verdict_outcome && (
        <div className="card mt-6 border-emerald-400/30 p-5 text-sm">
          <p className="text-base font-semibold text-emerald-300">{OUTCOME_LABELS[d.verdict_outcome]} · {formatDay(d.decided_at)}</p>
          <p className="mt-2 whitespace-pre-wrap text-slate-200">{d.verdict_summary}</p>
          {d.verdict_remedy && <p className="mt-2 text-slate-200">Remedy: {d.verdict_remedy}</p>}
          {d.appeal_result && <p className="mt-2 text-slate-300">Appeal: {d.appeal_result}</p>}
        </div>
      )}

      {d.status === "decided" && (
        <form method="post" action={action} className="card mt-4 p-5">
          <p className="font-semibold text-white">Public case gallery</p>
          <p className="mt-1 text-sm text-slate-400">
            Read the summary carefully: no names, businesses, contact details, addresses or exact dates.

            {d.published_at ? ` Published ${formatDay(d.published_at)}.` : ""}
          </p>
          {(d.claimant_opt_out || d.respondent_opt_out) && (
            <div className="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-amber-100">
              <p className="font-semibold">Takedown request. The decision is yours.</p>
              <p className="mt-1 whitespace-pre-wrap">{d.gallery_request_note}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button name="action" value="gallery_remove" className="btn-secondary !px-4 !py-2">Take it down and tell them</button>
                <button name="action" value="gallery_keep" className="btn-secondary !px-4 !py-2">Keep it and tell them</button>
              </div>
            </div>
          )}
          <textarea name="public_summary" className="input mt-3 min-h-[130px]" defaultValue={d.public_summary ?? ""} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button name="action" value="save_public" className="btn-secondary !px-4 !py-2">Save summary</button>
            {d.published_at ? (
              <button name="action" value="unpublish" className="btn-secondary !px-4 !py-2">Remove from gallery</button>
            ) : (
              <button name="action" value="publish" className="btn-primary !px-4 !py-2">Publish</button>
            )}
          </div>
        </form>
      )}

      {/* The two sides */}
      <div className="mt-8 grid gap-5">
        {d.claimant_rundown && <RundownView title={`${d.claimant_role}'s side (raised the case)`} rundown={d.claimant_rundown} showFlags />}
        <Statement title={`${d.claimant_role}'s statement · ${formatDay(d.submitted_at)}`} text={d.claimant_statement} />
        <div>
          <p className="readout-label mb-2">{d.claimant_role}&apos;s evidence</p>
          <EvidenceList files={submitted.filter((e) => e.party === "claimant")} hrefFor={(f) => href(f.id)} empty="No files." />
        </div>
        {d.respondent_statement ? (
          <>
            <Statement title={`${other}'s defence · ${formatDay(d.responded_at)}`} text={d.respondent_statement} />
            <div>
              <p className="readout-label mb-2">{other}&apos;s evidence</p>
              <EvidenceList files={submitted.filter((e) => e.party === "respondent")} hrefFor={(f) => href(f.id)} empty="No files." />
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-400">
            {d.status === "awaiting_response" ? `The ${other} has until ${formatDay(d.response_due_at)} to reply.` : d.decided_without_reply ? `The ${other} did not reply in time.` : ""}
          </p>
        )}
      </div>

      {bundle.questions.length > 0 && (
        <div className="card mt-8 overflow-hidden">
          <div className="panel-head">Follow-up questions</div>
          <ol className="divide-y divide-slate-800">
            {bundle.questions.map((q) => (
              <li key={q.id} className="p-4 text-sm">
                <p className="readout-label">
                  Round {q.round} · {q.asked_by === "ai" ? "AI" : "Admin"} asked the {roles[q.party]} · {formatDay(q.created_at)}
                </p>
                <p className="mt-1 font-medium text-white">{q.question}</p>
                <p className="mt-2 whitespace-pre-wrap text-slate-300">
                  {q.answer ?? (d.status === "awaiting_info" && q.round === d.info_round ? "Not answered yet." : "Not answered by the deadline.")}
                </p>
                {q.answered_at && <p className="mt-1 text-xs text-slate-500">Answered {formatDay(q.answered_at)}</p>}
              </li>
            ))}
          </ol>
        </div>
      )}

      {strikes.length > 0 && (
        <div className="mt-8">
          <p className="readout-label">Strikes from this case</p>
          <ul className="mt-2 space-y-2">
            {strikes.map((s) => (
              <li key={s.id} className="card flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                <span className={s.revoked_at ? "text-slate-500 line-through" : "text-slate-200"}>
                  {s.party_type} · {s.reason} · until {formatDay(s.expires_at)}
                </span>
                {!s.revoked_at && (
                  <form method="post" action={action}>
                    <input type="hidden" name="action" value="revoke_strike" />
                    <input type="hidden" name="strike_id" value={s.id} />
                    <button className="text-red-300 hover:text-red-200">Remove strike</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {opinions.length > 0 && (
        <div className="mt-8">
          <p className="readout-label">Public opinions</p>
          <ul className="mt-2 space-y-2">
            {opinions.map((o) => (
              <li key={o.id} className="card p-3 text-sm">
                <p className="whitespace-pre-wrap text-slate-200">{o.body}</p>
                <div className="mt-2 flex items-center gap-4">
                  <span className="text-xs text-slate-500">{o.status === "approved" ? "Shown" : "Waiting for check"}</span>
                  <form method="post" action={action} className="flex gap-3">
                    <input type="hidden" name="opinion_id" value={o.id} />
                    {o.status !== "approved" && <button name="action" value="opinion_approve" className="text-emerald-300">Show</button>}
                    <button name="action" value="opinion_hide" className="text-red-300">Hide</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!["decided", "appealed", "withdrawn"].includes(d.status) && (
        <form method="post" action={action} className="mt-10">
          <input type="hidden" name="action" value="withdraw" />
          <button className="text-sm text-slate-500 underline hover:text-slate-300">Close this case without a decision</button>
        </form>
      )}
    </div>
  );
}
