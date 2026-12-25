import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { MAX_PHOTOS, MAX_VIDEOS, storeLimitBytes } from "@/config/portfolio";
import { getService } from "@/config/services";
import { requireAdmin } from "@/lib/admin-auth";
import { isPortfolioConfigured, storedBytes, type PilotMediaRow } from "@/lib/portfolio";
import { isExpired, type PilotPapersRow } from "@/lib/papers";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pilot portfolios",
  robots: { index: false, follow: false },
};

const DONE: Record<string, string> = {
  hidden: "Hidden from the public. The pilot sees it marked as hidden on their desk.",
  shown: "Showing again.",
  deleted: "Deleted, with its files.",
  error: "That did not work. Try again.",
};

function mb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default async function AdminPortfolioPage({ searchParams }: { searchParams?: { done?: string } }) {
  const session = await requireAdmin("dispatch");
  if (!session) redirect("/admin");
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("pilot_media")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(300);
  const rows = (data ?? []) as PilotMediaRow[];
  const { data: papersData, error: papersError } = await supabase
    .from("pilot_papers")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(300);
  const papers = ((papersData ?? []) as PilotPapersRow[]).filter(
    (p) => p.certificate_number || p.certificate_holder || p.insurer || p.insurance_expires_on || p.proof_path,
  );
  const pilotIds = Array.from(new Set([...rows, ...papers].map((r) => r.pilot_id)));
  const { data: pilotRows } = pilotIds.length
    ? await supabase.from("pilots").select("id, business_name, city, is_verified").in("id", pilotIds)
    : { data: [] };
  const pilots = new Map(
    ((pilotRows ?? []) as { id: string; business_name: string; city: string; is_verified: boolean | null }[]).map((p) => [p.id, p]),
  );
  const used = error ? 0 : await storedBytes(supabase).catch(() => 0);
  const limit = storeLimitBytes();
  const share = Math.min(100, Math.round((used / limit) * 100));

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="dispatch" title="Pilot portfolios" />

      {searchParams?.done && DONE[searchParams.done] && (
        <p role="status" className="mt-6 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-200">
          {DONE[searchParams.done]}
        </p>
      )}

      <section className="card mt-6 p-5">
        <p className="readout-label">Free storage used</p>
        <p className="mt-1 text-2xl font-bold text-white">
          {mb(used)} <span className="text-base font-normal text-slate-400">of {mb(limit)} ({share}%)</span>
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
          <div className={`h-full ${share >= 80 ? "bg-amber-400" : "bg-emerald-400"}`} style={{ width: `${share}%` }} />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Files are in Vercel Blob on the free plan: 1 GB stored and 10 GB of viewing a month. New uploads stop
          by themselves at {mb(limit)}, so the free limit is never crossed. Each pilot can add {MAX_PHOTOS} photos and{" "}
          {MAX_VIDEOS} video, about 12 MB in all. Viewing is checked in Vercel under Storage, then
          hire-a-drone-portfolio.
        </p>
        {!isPortfolioConfigured() && (
          <p className="mt-2 text-sm text-amber-200">Uploads are off: BLOB_READ_WRITE_TOKEN is missing in Vercel.</p>
        )}
        {error && (
          <p className="mt-2 text-sm text-amber-200">
            The portfolio table is missing. Run supabase/pilot-portfolio-2026-12-07.sql in the Supabase SQL editor.
          </p>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-white">Certificates and insurance</h2>
        <p className="mt-1 text-sm text-slate-400">
          Added by pilots, and optional. Clients are told we have not checked them. Files open through a link that works
          for 10 minutes.
        </p>
        {papersError ? (
          <p className="mt-4 text-sm text-amber-200">
            The table is missing. Run supabase/pilot-papers-2026-12-25.sql in the Supabase SQL editor.
          </p>
        ) : papers.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">Nothing added yet.</p>
        ) : (
          <ul className="card mt-4 divide-y divide-slate-800">
            {papers.map((row) => (
              <li key={row.pilot_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 break-words">
                  <p className="font-semibold text-white">{pilots.get(row.pilot_id)?.business_name ?? "Unknown pilot"}</p>
                  <p className="text-slate-300">
                    Certificate: {row.certificate_number ?? "not added"}
                    {row.certificate_holder ? `, held by ${row.certificate_holder}` : ""}
                  </p>
                  <p className="text-slate-300">
                    Insurance: {row.insurer ?? "insurer not added"}
                    {row.insurance_expires_on ? `, until ${row.insurance_expires_on}` : ""}
                    {isExpired(row.insurance_expires_on) && <span className="text-amber-200"> (expired)</span>}
                  </p>
                </div>
                {row.proof_path ? (
                  <a
                    href={`/api/admin/papers/${row.pilot_id}`}
                    target="_blank"
                    rel="noopener"
                    className="btn-secondary !px-3 !py-1.5"
                  >
                    Open proof
                  </a>
                ) : (
                  <span className="text-slate-500">No file</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-white">Latest uploads</h2>
        <p className="mt-1 text-sm text-slate-400">
          Hide anything that is not drone work, shows faces or number plates, or looks copied. Hidden items stay on
          the pilot&apos;s desk, marked as hidden.
        </p>
        {rows.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">No uploads yet.</p>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {rows.map((row) => {
              const pilot = pilots.get(row.pilot_id);
              return (
                <li key={row.id} className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/50">
                  <a href={row.url} target="_blank" rel="noopener noreferrer" className="relative block aspect-video bg-slate-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={row.thumb_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                    {row.kind === "video" && (
                      <span className="badge absolute left-2 top-2 bg-slate-950/80">▶ Video {row.duration_s ? `${Math.round(Number(row.duration_s))}s` : ""}</span>
                    )}
                    {row.hidden_at && <span className="badge absolute right-2 top-2 border-red-500/40 bg-slate-950/80 text-red-200">Hidden</span>}
                  </a>
                  <div className="space-y-1 p-3 text-sm">
                    <p className="font-semibold text-white">
                      {pilot ? (
                        <a href={`/pilots/${pilot.id}`} className="hover:text-brand-200" target="_blank" rel="noopener">
                          {pilot.business_name}
                        </a>
                      ) : (
                        "Unknown pilot"
                      )}
                    </p>
                    <p className="text-slate-400">
                      {pilot?.city}
                      {pilot && !pilot.is_verified ? " · not listed" : ""} · {mb(Number(row.bytes) || 0)}
                    </p>
                    {(row.caption || row.service_slug) && (
                      <p className="text-slate-300">
                        {[row.caption, row.service_slug ? getService(row.service_slug)?.shortName : null].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    <p className="text-xs text-slate-500">
                      {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(
                        new Date(row.created_at),
                      )}{" "}
                      UTC
                    </p>
                    <div className="flex gap-2 pt-1">
                      <form method="post" action="/api/admin/portfolio">
                        <input type="hidden" name="id" value={row.id} />
                        <input type="hidden" name="action" value={row.hidden_at ? "show" : "hide"} />
                        <button type="submit" className="btn-secondary !px-3 !py-1.5">
                          {row.hidden_at ? "Show again" : "Hide"}
                        </button>
                      </form>
                      <form method="post" action="/api/admin/portfolio">
                        <input type="hidden" name="id" value={row.id} />
                        <input type="hidden" name="action" value="delete" />
                        <button type="submit" className="btn-secondary !px-3 !py-1.5 !text-red-300">
                          Delete
                        </button>
                      </form>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
