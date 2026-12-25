import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MARKET_LIST, getMarket } from "@/config/markets";
import { getService } from "@/config/services";
import { isDispatchAdmin } from "@/lib/admin-auth";
import { claimCampaignSummary, isInstantlyConfigured } from "@/lib/instantly";
import { getAutopilot, perMailboxToday } from "@/lib/outreach-autopilot";
import { requireAdmin } from "@/lib/admin-auth";
import { OUTREACH_RULES, emailEligibility, type Prospect } from "@/lib/outreach";
import { scoreTest } from "@/lib/email-test";
import { DRAFT_RETENTION_DAYS, loadEmailTest, loadSuppressions, purgeStaleProspects } from "@/lib/outreach-db";
import { getServiceClient } from "@/lib/supabase";
import { lastDemandMap } from "@/lib/demand";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pre-built profiles",
  robots: { index: false, follow: false },
};

type Search = Record<string, string | undefined>;

async function load() {
  try {
    const supabase = getServiceClient();
    await purgeStaleProspects(supabase).catch((e) => console.error("[outreach] purge failed", e));
    const [{ data, error }, suppressed] = await Promise.all([
      supabase.from("prospects").select("*").order("created_at", { ascending: false }).limit(5000),
      loadSuppressions(supabase),
    ]);
    if (error) throw new Error(error.message);
    const finder = await supabase.from("prospect_candidates").select("status").limit(20000);
    const finderCounts: Record<string, number> = {};
    for (const row of (finder.data ?? []) as { status: string }[]) {
      finderCounts[row.status] = (finderCounts[row.status] ?? 0) + 1;
    }
    return { prospects: (data ?? []) as Prospect[], suppressed, finderCounts, error: null as string | null };
  } catch (error) {
    return {
      prospects: [] as Prospect[],
      suppressed: new Set<string>(),
      finderCounts: {} as Record<string, number>,
      error: error instanceof Error ? error.message : "Could not load prospects.",
    };
  }
}

function Notice({ searchParams }: { searchParams: Search }) {
  const lines: string[] = [];
  if (searchParams.imported !== undefined) {
    lines.push(
      `Imported ${searchParams.imported}. Skipped ${searchParams.duplicates ?? 0} duplicates and ${searchParams.opted_out ?? 0} opted out.`,
    );
  }
  if (searchParams.found) {
    const [found, checked, added] = searchParams.found.split(":");
    lines.push(`Finder: ${found} new businesses from public registers, ${checked} websites read, ${added} drafts added.`);
  }
  if (searchParams.campaign === "paused") lines.push("Outreach paused. No more cold emails go out until you switch the autopilot on again.");
  if (searchParams.campaign?.startsWith("on:")) {
    lines.push(`Outreach autopilot on. The Worker AI runs the campaigns every morning from ${searchParams.campaign.slice(3)}.`);
  }
  if (searchParams.pushed !== undefined) lines.push(`Sent ${searchParams.pushed} to the Instantly campaign.`);
  if (searchParams.deleted) lines.push("Draft deleted and added to the do-not-contact list.");
  if (searchParams.problems) lines.push(`Problems: ${searchParams.problems}`);
  if (searchParams.error) lines.push(`Error: ${searchParams.error}`);
  if (!lines.length) return null;
  return (
    <div role="status" className="mt-6 space-y-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-200">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}

export default async function OutreachPage({ searchParams = {} }: { searchParams?: Search }) {
  if (!(await isDispatchAdmin())) redirect("/admin");
  const { prospects, suppressed, finderCounts, error } = await load();
  const instantly = isInstantlyConfigured();
  const owner = Boolean(await requireAdmin("settings"));
  const campaign = instantly ? await claimCampaignSummary() : null;
  const autopilot = instantly ? await getAutopilot(getServiceClient()).catch(() => null) : null;
  const demand = await lastDemandMap(getServiceClient()).catch(() => null);

  const testRows = await loadEmailTest(getServiceClient()).catch(() => null);
  const test = testRows?.length ? scoreTest(testRows) : null;

  const rows = prospects.map((p) => ({ p, eligibility: emailEligibility(p, suppressed) }));
  const byCountry = MARKET_LIST.map((market) => {
    const mine = rows.filter((r) => r.p.country_code === market.code);
    return {
      market,
      total: mine.length,
      sendable: mine.filter((r) => r.p.status === "ready" && r.eligibility.ok).length,
      emailed: mine.filter((r) => r.p.status === "emailed").length,
      claimed: mine.filter((r) => r.p.status === "claimed").length,
    };
  });
  const filter = searchParams.country;
  const visible = rows.filter((r) => !filter || r.p.country_code === filter).slice(0, 300);

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">Admin</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white">Pre-built profiles</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            Drafts built from public business information. They are never public. Each business gets a private link to
            claim or delete its draft. Unclaimed drafts are deleted {DRAFT_RETENTION_DAYS} days after the first email.
          </p>
        </div>
        <Link href="/admin" className="btn-secondary !px-4 !py-2">
          Back to dispatch
        </Link>
      </div>

      {error && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}. Run supabase/outreach.sql in Supabase if the tables are missing.
        </p>
      )}
      <Notice searchParams={searchParams} />

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-2 pr-4">Country</th>
              <th className="py-2 pr-4">Drafts</th>
              <th className="py-2 pr-4">Ready to email</th>
              <th className="py-2 pr-4">Emailed</th>
              <th className="py-2 pr-4">Claimed</th>
              <th className="py-2">Rule</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-200">
            {byCountry.map(({ market, total, sendable, emailed, claimed }) => (
              <tr key={market.code}>
                <td className="py-2 pr-4">
                  <Link href={`/admin/outreach?country=${market.code}`} className="prose-link">
                    {market.flag} {market.name}
                  </Link>
                </td>
                <td className="py-2 pr-4">{total}</td>
                <td className="py-2 pr-4">{sendable}</td>
                <td className="py-2 pr-4">{emailed}</td>
                <td className="py-2 pr-4">{claimed}</td>
                <td className={`py-2 text-xs ${OUTREACH_RULES[market.code].open ? "text-slate-400" : "text-amber-300"}`}>
                  {OUTREACH_RULES[market.code].rule}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form method="post" action="/api/admin/outreach/find" className="card mt-8 flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-lg font-semibold text-white">Automatic finder</p>
          <p className="mt-1 text-sm text-slate-400">
            Runs every night. Reads Australia&apos;s CASA operator register and Companies House, then each
            company&apos;s own website. Queue: {finderCounts.pending ?? 0} waiting · {finderCounts.added ?? 0} added ·{" "}
            {finderCounts.no_email ?? 0} no published email · {(finderCounts.no_website ?? 0) + (finderCounts.not_drone ?? 0)}{" "}
            no drone website found.
          </p>
        </div>
        <button type="submit" className="btn-secondary">
          Run finder now
        </button>
      </form>


      {campaign && (
        <div className="card mt-8 p-5">
          <p className="text-lg font-semibold text-white">Claim email campaign (Instantly)</p>
          {"error" in campaign ? (
            <p className="mt-1 text-sm text-red-300">Could not read the campaign: {campaign.error}</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-slate-300">
                Status: <strong className="text-white">{campaign.state === "active" ? "On" : campaign.state === "draft" ? "Not started" : campaign.state === "paused" ? "Paused" : campaign.state}</strong>
                {campaign.startDate ? ` · first sending day ${campaign.startDate}` : ""}
                {campaign.dailyLimit ? ` · up to ${campaign.dailyLimit} emails a day across ${campaign.mailboxes} mailboxes` : ""}
                {campaign.hasPlaceholder ? " · footer address not filled in yet" : ""}
              </p>
              {autopilot && (
                <p className="mt-2 text-sm text-slate-300">
                  Autopilot:{" "}
                  <strong className="text-white">
                    {autopilot.mode === "on"
                      ? `On${autopilot.from ? ` from ${autopilot.from}` : ""}`
                      : autopilot.mode === "safety_paused"
                        ? "Paused for safety"
                        : "Off"}
                  </strong>
                  {autopilot.reason && autopilot.mode !== "on" ? ` · ${autopilot.reason}` : ""} · today&apos;s ramp {perMailboxToday()} a day per mailbox
                </p>
              )}
              <p className="mt-2 text-xs text-slate-500">
                When the autopilot is on, the Worker AI runs every morning: it checks bounce and unsubscribe rates (and pauses
                everything if they are too high), takes poor matches out, keeps your postal address in the footer, adds the
                day&apos;s new drafts that pass the legal check, raises the daily amount on the warm-up ramp, and logs it all
                in its track record.
              </p>
              {owner && autopilot?.mode !== "on" && (
                <form method="post" action="/api/admin/outreach/campaign" className="mt-4 flex flex-wrap items-end gap-3">
                  <input type="hidden" name="action" value="on" />
                  <label className="text-sm text-slate-300">
                    First sending day
                    <input name="from" type="date" required className="input mt-1" defaultValue={autopilot?.from ?? ""} />
                  </label>
                  <button type="submit" className="btn-primary">
                    Switch autopilot on
                  </button>
                </form>
              )}
              {owner && (autopilot?.mode === "on" || campaign.state === "active") && (
                <form method="post" action="/api/admin/outreach/campaign" className="mt-4">
                  <input type="hidden" name="action" value="pause" />
                  <button type="submit" className="btn-secondary">
                    Pause all cold email
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      )}
      {test && (
        <div className="card mt-8 p-5" id="email-test">
          <p className="text-lg font-semibold text-white">A/B test of the first email</p>
          <p className="mt-1 text-sm text-slate-400">
            Pilots never emailed before, with a found job near them, get one version at random. What counts is claimed profiles.
          </p>
          <table className="mt-4 w-full max-w-lg text-left text-sm text-slate-200">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-4">Version</th>
                <th className="py-2 pr-4">Emailed</th>
                <th className="py-2">Claimed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {([["A: claim your profile", test.a], ["B: jobs first", test.b]] as const).map(([name, side]) => (
                <tr key={name}>
                  <td className="py-2 pr-4">{name}</td>
                  <td className="py-2 pr-4">{side.sent}</td>
                  <td className="py-2">{side.claimed}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-sm text-slate-300">{test.verdict ?? "No clear answer yet."}</p>
        </div>
      )}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <form method="post" action="/api/admin/outreach/import" encType="multipart/form-data" className="card p-5">
          <p className="text-lg font-semibold text-white">1. Import drafts</p>
          <p className="mt-1 text-sm text-slate-400">
            CSV with one business per row.{" "}
            <a href="/api/admin/outreach/template" className="prose-link">
              Download the template
            </a>
            . Duplicates, existing pilots and opted-out businesses are skipped.
          </p>
          <input type="file" name="file" accept=".csv,text/csv" className="mt-4 block w-full text-sm text-slate-300" />
          <button type="submit" className="btn-primary mt-4">
            Import
          </button>
        </form>

        <form method="post" action="/api/admin/outreach/export" className="card p-5">
          <p className="text-lg font-semibold text-white">2. Send the next batch</p>
          <p className="mt-1 text-sm text-slate-400">
            Only drafts that pass the legal check go out. Start at 20 a day per mailbox and build up.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="text-sm text-slate-300">
              Country
              <select name="country" className="input mt-1" defaultValue={filter ?? ""}>
                <option value="">All open countries</option>
                {MARKET_LIST.filter((m) => OUTREACH_RULES[m.code].open).map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm text-slate-300">
              How many
              <input name="limit" type="number" min={1} max={500} defaultValue={40} className="input mt-1" />
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {instantly && (
              <button type="submit" name="mode" value="instantly" className="btn-primary">
                Add to Instantly campaign
              </button>
            )}
            <button type="submit" name="mode" value="csv" className="btn-secondary">
              Download CSV for Instantly
            </button>
          </div>
        </form>
      </div>

      <h2 className="mt-10 text-xl font-bold text-white">Where jobs are appearing</h2>
      <p className="mt-2 max-w-3xl text-sm text-slate-400">
        Job briefs on the site and Job Radar finds, grouped by place, against the pilots who cover them. Each morning the
        Worker AI searches for drone businesses near the top places with no pilot (in countries we may email), and the
        claim emails go to drafts near these places first. The legal check per country still decides who is emailed.
        {demand ? ` Updated ${new Date(demand.at).toLocaleString("en-GB", { timeZone: "Europe/London" })}.` : " Not built yet: it appears after the Worker AI's next run."}
      </p>
      {demand && demand.hotspots.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-4">Place</th>
                <th className="py-2 pr-4">Jobs on site</th>
                <th className="py-2 pr-4">Social posts</th>
                <th className="py-2 pr-4">Pilots in range</th>
                <th className="py-2 pr-4">Drafts near</th>
                <th className="py-2 pr-4">Need</th>
                <th className="py-2">Cold email</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              {demand.hotspots.slice(0, 25).map((h) => (
                <tr key={h.key}>
                  <td className="py-2 pr-4 font-semibold text-white">
                    {h.label} <span className="text-xs font-normal text-slate-500">{h.isoCode.toUpperCase()}</span>
                  </td>
                  <td className="py-2 pr-4">{h.briefs}</td>
                  <td className="py-2 pr-4">{h.radar}</td>
                  <td className="py-2 pr-4">{h.pilotsInRange}</td>
                  <td className="py-2 pr-4">{h.draftsNear}</td>
                  <td className="py-2 pr-4">{h.need}</td>
                  <td className="py-2 text-xs">
                    {h.emailable ? (
                      <span className="text-emerald-300">Allowed</span>
                    ) : (
                      <span className="text-slate-400">{h.market ? "Held (law or not open)" : "Not a country we email yet"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {demand.unplaced > 0 && (
            <p className="mt-2 text-xs text-slate-500">{demand.unplaced} signals have no town yet and are left out.</p>
          )}
        </div>
      )}

      <h2 className="mt-10 text-xl font-bold text-white">
        Drafts {filter ? `in ${getMarket(filter)?.name ?? filter}` : ""}{" "}
        <span className="text-sm font-normal text-slate-500">(newest 300)</span>
      </h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-2 pr-4">Business</th>
              <th className="py-2 pr-4">Base</th>
              <th className="py-2 pr-4">Email</th>
              <th className="py-2 pr-4">Services</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-200">
            {visible.map(({ p, eligibility }) => (
              <tr key={p.id} className="align-top">
                <td className="py-2 pr-4">
                  <p className="font-semibold text-white">{p.business_name}</p>
                  <p className="text-xs text-slate-500">
                    {p.legal_form.replace("_", " ")}
                    {p.company_number ? ` · ${p.company_number}` : ""}
                    {p.licence_ref ? ` · ${p.licence_ref}` : ""}
                  </p>
                </td>
                <td className="py-2 pr-4">
                  {getMarket(p.country_code)?.flag} {p.city ?? "Unknown"}
                </td>
                <td className="py-2 pr-4 text-xs">{p.business_email ?? "None"}</td>
                <td className="py-2 pr-4 text-xs">
                  {p.specialties.map((s) => getService(s)?.shortName ?? s).join(", ") || "None"}
                </td>
                <td className="py-2 pr-4 text-xs">
                  {p.status === "ready" ? (
                    <span className={eligibility.ok ? "text-emerald-300" : "text-amber-300"}>{eligibility.reason}</span>
                  ) : (
                    <span className="text-slate-300">{p.status}</span>
                  )}
                </td>
                <td className="py-2 text-right">
                  {p.status !== "claimed" && (
                    <form method="post" action="/api/admin/outreach/delete">
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" className="text-xs text-red-300 hover:underline">
                        Delete
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-500">
                  No drafts yet. Import a CSV to start.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
