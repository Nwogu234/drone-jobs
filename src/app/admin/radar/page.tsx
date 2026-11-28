import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import RadarFollowupCard from "@/components/RadarFollowupCard";
import RadarLeadCard, { type RadarWorker } from "@/components/RadarLeadCard";
import { RadarPasteBox, RadarScanButton } from "@/components/RadarTools";
import { FOLLOWUP_MAX_DAYS, RADAR_AUTO_SCAN_MINUTES, isFollowupDue } from "@/config/radar";
import { getService } from "@/config/services";
import { can, getAdminSession } from "@/lib/admin-auth";
import { hasWriter } from "@/lib/radar/classify";
import { feedUrls } from "@/lib/radar/sources";
import type { RadarLead } from "@/lib/radar/types";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Job Radar",
  robots: { index: false, follow: false },
};

type Tab = "new" | "followups" | "posted" | "skipped";

const TABS: { key: Tab; label: string }[] = [
  { key: "new", label: "To reply" },
  { key: "followups", label: "Follow-ups" },
  { key: "posted", label: "Posted" },
  { key: "skipped", label: "Not jobs" },
];

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(
    new Date(value),
  );
}

export default async function RadarPage({ searchParams }: { searchParams?: { tab?: string } }) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  if (!can(session, "radar")) redirect("/admin");

  const tab: Tab =
    searchParams?.tab === "posted" || searchParams?.tab === "skipped" || searchParams?.tab === "followups"
      ? searchParams.tab
      : "new";
  const manager = can(session, "manageWorkers");
  const me = session.userId ?? "lord";

  let leads: RadarLead[] = [];
  let workers: (RadarWorker & { role: string })[] = [];
  let recentPosted: { handled_by: string | null; handled_at: string | null }[] = [];
  type ScanRow = { started_at: string; added: number; notes: string | null };
  let lastScan: ScanRow | null = null;
  let openCount = 0;
  let followups: RadarLead[] = [];
  let loadError: string | null = null;

  try {
    const supabase = getServiceClient();
    let query = supabase.from("radar_leads").select("*").eq("status", tab === "followups" ? "posted" : tab);
    if (tab === "new") {
      query = query.order("confidence", { ascending: false }).order("found_at", { ascending: false });
      if (!manager && session.userId) query = query.or(`assigned_to.is.null,assigned_to.eq.${session.userId}`);
    } else {
      query = query.order("handled_at", { ascending: false });
      if (tab === "skipped") query = query.neq("handled_by", "radar");
      if (!manager) query = query.eq("handled_by", me);
    }
    let countQuery = supabase.from("radar_leads").select("id", { count: "exact", head: true }).eq("status", "new");
    if (!manager && session.userId) countQuery = countQuery.or(`assigned_to.is.null,assigned_to.eq.${session.userId}`);

    const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
    // Posted comments that may be due a check for answers. Workers only see their own.
    let followupQuery = supabase
      .from("radar_leads")
      .select("*")
      .eq("status", "posted")
      .gte("handled_at", new Date(Date.now() - FOLLOWUP_MAX_DAYS * 86_400_000).toISOString())
      .order("handled_at", { ascending: true });
    if (!manager) followupQuery = followupQuery.eq("handled_by", me);
    const [leadsResult, workersResult, postedResult, scanResult, countResult, followupResult] = await Promise.all([
      query.limit(100),
      manager
        ? supabase.from("admin_users").select("id, name, role").eq("is_active", true).order("name")
        : Promise.resolve({ data: [], error: null }),
      manager
        ? supabase.from("radar_leads").select("handled_by, handled_at").eq("status", "posted").gte("handled_at", weekAgo)
        : Promise.resolve({ data: [], error: null }),
      supabase.from("radar_scans").select("started_at, added, notes").order("started_at", { ascending: false }).limit(1),
      countQuery,
      followupQuery.limit(300),
    ]);
    loadError = leadsResult.error?.message ?? null;
    leads = (leadsResult.data ?? []) as RadarLead[];
    workers = (workersResult.data ?? []) as (RadarWorker & { role: string })[];
    recentPosted = (postedResult.data ?? []) as typeof recentPosted;
    lastScan = (scanResult.data?.[0] as ScanRow | undefined) ?? null;
    openCount = countResult.count ?? 0;
    followups = ((followupResult.data ?? []) as RadarLead[]).filter((lead) => isFollowupDue(lead));
    if (tab === "followups") leads = followups;
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load the radar.";
  }

  const names = new Map<string, string>(workers.map((w) => [w.id, w.name]));
  names.set("lord", "Lord admin");
  if (session.userId) names.set(session.userId, session.name);
  const scanIsOld =
    !lastScan || Date.now() - new Date(lastScan.started_at).getTime() > RADAR_AUTO_SCAN_MINUTES * 60_000;

  // What each person posted, for checking and paying workers.
  const today = new Date().toISOString().slice(0, 10);
  const tally = new Map<string, { today: number; week: number }>();
  for (const row of recentPosted) {
    if (!row.handled_by) continue;
    const entry = tally.get(row.handled_by) ?? { today: 0, week: 0 };
    entry.week += 1;
    if (row.handled_at?.startsWith(today)) entry.today += 1;
    tally.set(row.handled_by, entry);
  }

  const setup = [
    { label: "Reply writer (ANTHROPIC_API_KEY)", ok: hasWriter() },
    { label: "Bluesky account (BLUESKY_HANDLE, BLUESKY_APP_PASSWORD)", ok: Boolean(process.env.BLUESKY_HANDLE && process.env.BLUESKY_APP_PASSWORD) },
    { label: `Google Alerts feeds (RADAR_FEED_URLS): ${feedUrls().length}`, ok: feedUrls().length > 0 },
    { label: "Reddit developer access (optional: REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET)", ok: Boolean(process.env.REDDIT_CLIENT_ID) },
    { label: "Daily automatic scan (CRON_SECRET)", ok: Boolean(process.env.CRON_SECRET) },
  ];

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="radar" title="Job Radar" />
      <p className="mt-3 max-w-3xl text-sm text-slate-400">
        People asking for drone work on public social media. For each one: read the post, tweak the reply so it
        sounds like you, press <strong className="text-slate-200">Copy reply &amp; open post</strong>, paste it as a
        comment from your own account, then press <strong className="text-slate-200">Done</strong>. Only send a
        private message if the person asks for one, and follow each group&apos;s rules. New here? Read the{" "}
        <a href="/admin/handbook" className="text-brand-300 underline underline-offset-2">
          Handbook
        </a>{" "}
        first.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <RadarScanButton autoScan={scanIsOld} />
        <p className="text-xs text-slate-500">
          {lastScan ? `Last looked ${formatDate(lastScan.started_at)} UTC` : "Has not looked yet"}
        </p>
      </div>

      {loadError && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          Could not load the radar: {loadError}. If the tables are missing, run supabase/admin-team-and-radar.sql in
          Supabase.
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section>
          <nav className="flex flex-wrap gap-2" aria-label="Radar lists">
            {TABS.map((t) => (
              <a
                key={t.key}
                href={t.key === "new" ? "/admin/radar" : `/admin/radar?tab=${t.key}`}
                aria-current={t.key === tab ? "page" : undefined}
                className={`btn-secondary !px-4 !py-2 ${t.key === tab ? "!border-brand-500 !text-white" : ""}`}
              >
                {t.label}
                {t.key === "new" ? ` (${openCount})` : ""}
                {t.key === "followups" ? ` (${followups.length})` : ""}
              </a>
            ))}
          </nav>
          {leads.length === 0 ? (
            <p className="card mt-5 p-6 text-sm text-slate-400">
              {tab === "new"
                ? "Nothing waiting. Press Look for new posts, or paste one you found."
                : tab === "followups"
                  ? "No comments to check right now. Comments come back here a day after you post them."
                  : "Nothing here yet."}
            </p>
          ) : (
            <div className="mt-5 space-y-5">
              {tab === "followups" && (
                <p className="text-sm text-slate-400">
                  Open each comment, answer anyone who replied (a private message is fine if they asked for one), then
                  press a button so it comes back again later.
                </p>
              )}
              {tab === "followups" && leads.map((lead) => (
                <RadarFollowupCard
                  key={lead.id}
                  lead={lead}
                  postedByName={manager && lead.handled_by ? names.get(lead.handled_by) ?? null : null}
                />
              ))}
              {tab !== "followups" && leads.map((lead) => (
                <RadarLeadCard
                  key={lead.id}
                  lead={lead}
                  serviceName={getService(lead.service_slug)?.shortName ?? null}
                  workers={workers}
                  canAssign={manager}
                  handledByName={lead.handled_by ? names.get(lead.handled_by) ?? null : null}
                />
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <RadarPasteBox />

          {manager && (
            <div className="card p-5">
              <h2 className="text-lg font-semibold text-white">Replies posted</h2>
              {tally.size === 0 ? (
                <p className="mt-2 text-sm text-slate-400">None in the last 7 days.</p>
              ) : (
                <table className="mt-3 w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="py-1 font-semibold">Who</th>
                      <th className="py-1 font-semibold">Today</th>
                      <th className="py-1 font-semibold">7 days</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {Array.from(tally.entries()).map(([who, counts]) => (
                      <tr key={who}>
                        <td className="py-1.5 text-slate-200">{names.get(who) ?? "Former member"}</td>
                        <td className="py-1.5 text-slate-300">{counts.today}</td>
                        <td className="py-1.5 text-slate-300">{counts.week}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {can(session, "settings") && (
            <div className="card p-5">
              <h2 className="text-lg font-semibold text-white">Setup</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {setup.map((item) => (
                  <li key={item.label} className={item.ok ? "text-emerald-300" : "text-slate-400"}>
                    {item.ok ? "✓" : "○"} {item.label}
                  </li>
                ))}
              </ul>
              {lastScan?.notes && (
                <p className="mt-3 whitespace-pre-line text-xs text-amber-200/80">Last scan: {lastScan.notes}</p>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
