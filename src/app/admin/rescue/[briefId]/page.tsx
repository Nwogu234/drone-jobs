import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { getService, urgencyLabel } from "@/config/services";
import { getAdminSession, can } from "@/lib/admin-auth";
import { briefReference, countryName } from "@/lib/brief-text";
import { isRescueCampaignConfigured } from "@/lib/instantly";
import { MAX_EMAILS_PER_JOB, jobArea, type RescueRow } from "@/lib/job-rescue";
import { getServiceClient } from "@/lib/supabase";
import type { JobBrief } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Find pilots for a job",
  robots: { index: false, follow: false },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS_STYLE: Record<string, string> = {
  sent: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  claimed: "border-cyan-400/40 bg-cyan-400/10 text-cyan-200",
  waiting: "border-amber-400/50 bg-amber-400/10 text-amber-200",
  manual: "border-violet-400/40 bg-violet-400/10 text-violet-200",
  blocked: "border-slate-700 bg-slate-800 text-slate-400",
  no_email: "border-slate-700 bg-slate-800 text-slate-400",
};

const STATUS_LABEL: Record<string, string> = {
  sent: "Emailed",
  claimed: "Claimed",
  waiting: "Ready to email",
  manual: "Contact by hand",
  blocked: "Not emailed",
  no_email: "No email",
};

type Row = RescueRow & { id: string; created_at: string };

export default async function RescuePage({
  params,
  searchParams,
}: {
  params: { briefId: string };
  searchParams?: { result?: string; notes?: string; error?: string };
}) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  if (!can(session, "dispatch")) redirect("/admin");
  if (!UUID.test(params.briefId)) notFound();

  const supabase = getServiceClient();
  const [{ data: briefRow }, { data: rescueRows, error: rescueError }] = await Promise.all([
    supabase.from("job_briefs").select("*").eq("id", params.briefId).maybeSingle(),
    supabase.from("job_rescues").select("*").eq("brief_id", params.briefId).order("created_at", { ascending: true }),
  ]);
  if (!briefRow) notFound();
  const brief = briefRow as JobBrief;
  const rows = (rescueRows ?? []) as Row[];
  const sent = rows.filter((r) => r.status === "sent" || r.status === "claimed").length;
  const [found, sentNow, waiting] = (searchParams?.result ?? "").split(":");
  const service = brief.custom_title ?? getService(brief.service_slug)?.shortName ?? brief.service_slug;

  return (
    <div className="container-page max-w-5xl py-8">
      <AdminNav session={session} current="dispatch" title="Find pilots for a job" />
      <Link href="/admin" className="prose-link mt-6 inline-block text-sm">
        ← Back to job briefs
      </Link>
      <h2 className="mt-3 text-2xl font-bold text-white">
        {service} in {brief.job_location_query}
      </h2>
      <p className="mt-1 text-sm text-slate-400">
        {countryName(brief.country_code)} · {urgencyLabel(brief.urgency)} ·{" "}
        <span className="readout text-xs">{briefReference(brief.id)}</span> · searching around{" "}
        <strong className="text-slate-200">{jobArea(brief)}</strong>
      </p>

      {(searchParams?.result || searchParams?.error) && (
        <div className="mt-5 rounded-xl border border-slate-700 bg-slate-900/60 p-4 text-sm text-slate-200">
          {searchParams.error ? (
            <p>Error: {searchParams.error}</p>
          ) : (
            <p>
              Checked {found} businesses this run. Emailed {sentNow}. {Number(waiting) > 0 && `${waiting} ready to email once the sending tool is set up.`}
            </p>
          )}
          {searchParams.notes && <p className="mt-1 text-slate-400">{searchParams.notes}</p>}
        </div>
      )}
      {rescueError && (
        <p className="mt-5 text-sm text-amber-200">
          Could not load results: {rescueError.message}. Has supabase/job-rescue.sql been run?
        </p>
      )}

      <div className="card mt-6 p-5 text-sm text-slate-300">
        <p>
          We look for drone businesses near the job: our own draft profiles first, then public registers (Companies
          House in the UK, the CASA list in Australia), then a web search. Each one with a published business email
          gets the job by email with a private link to claim a free profile and the job. Same rules as the profile
          emails: business addresses only, opt-out in every email, at most {MAX_EMAILS_PER_JOB} businesses per job and
          one job email per business per week.
        </p>
        <p className="mt-2 text-slate-400">
          Emailed so far for this job: {sent} of {MAX_EMAILS_PER_JOB}.{" "}
          {!isRescueCampaignConfigured() && "The sending tool is not set up yet, so nothing is emailed: businesses are saved as ready."}
        </p>
        <form method="post" action="/api/admin/rescue" className="mt-4">
          <input type="hidden" name="brief" value={brief.id} />
          <button type="submit" className="btn-amber">
            {rows.length ? "Search again" : "Find pilots for this job"}
          </button>
        </form>
      </div>

      {rows.length > 0 && (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-3">Business</th>
                <th className="py-2 pr-3">Contact</th>
                <th className="py-2 pr-3">Found in</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((row) => (
                <tr key={row.id} className="align-top">
                  <td className="py-2.5 pr-3">
                    <p className="font-medium text-white">{row.business_name}</p>
                    {row.website && (
                      <a href={row.website} target="_blank" rel="noopener noreferrer" className="prose-link text-xs">
                        {row.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                      </a>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">
                    {row.email && <p>{row.email}</p>}
                    {row.phone && (
                      <a href={`tel:${row.phone}`} className="prose-link text-xs">
                        {row.phone}
                      </a>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400">
                    {row.source === "draft" ? "Our drafts" : row.source === "register" ? "Public register" : "Web search"}
                  </td>
                  <td className="py-2.5">
                    <span className={`badge ${STATUS_STYLE[row.status] ?? STATUS_STYLE.blocked}`}>
                      {STATUS_LABEL[row.status] ?? row.status}
                    </span>
                    {row.reason && <p className="mt-1 text-xs text-slate-500">{row.reason}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
