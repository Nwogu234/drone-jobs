import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { getAdminSession, can } from "@/lib/admin-auth";
import {
  COUNTRIES_PER_RUN,
  ESTIMATED_RUN_COST_USD,
  RUN_EVERY_DAYS,
  isApifyConfigured,
  type BacklinkCountry,
  type BacklinkProspect,
  type ProspectKind,
} from "@/lib/backlink-radar";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Backlinks",
  robots: { index: false, follow: false },
};

type Search = Record<string, string | undefined>;

const KIND_LABEL: Record<ProspectKind, string> = {
  directory: "Directory: list us",
  news: "News site: pitch a story",
  pilot_site: "Drone business: invite to join",
  other: "Other: check the page",
};

interface JobRow {
  id: string;
  created_at: string;
  status: string;
  countries: string[];
  competitors: Record<string, string[]>;
  cost_usd: number;
  added: number | null;
  error: string | null;
}

async function load() {
  try {
    const supabase = getServiceClient();
    const [prospects, countries, jobs, competitors] = await Promise.all([
      supabase.from("backlink_prospects").select("*").order("score", { ascending: false }).limit(2000),
      supabase.from("backlink_countries").select("*").order("sort"),
      supabase.from("backlink_jobs").select("*").order("created_at", { ascending: false }).limit(8),
      supabase.from("backlink_competitors").select("country_code,domain,rank_in_country").order("rank_in_country"),
    ]);
    const err = prospects.error ?? countries.error ?? jobs.error ?? competitors.error;
    if (err) throw new Error(err.message);
    return {
      prospects: (prospects.data ?? []) as BacklinkProspect[],
      countries: (countries.data ?? []) as BacklinkCountry[],
      jobs: (jobs.data ?? []) as JobRow[],
      competitors: (competitors.data ?? []) as { country_code: string; domain: string }[],
      error: null as string | null,
    };
  } catch (error) {
    return {
      prospects: [] as BacklinkProspect[],
      countries: [] as BacklinkCountry[],
      jobs: [] as JobRow[],
      competitors: [] as { country_code: string; domain: string }[],
      error: error instanceof Error ? error.message : "Could not load the backlink queue.",
    };
  }
}

const STEP_TEXT: Record<string, string> = {
  idle: "Nothing due. The next run starts automatically.",
  not_configured: "APIFY_TOKEN is not set in Vercel yet.",
  no_countries: "No countries are switched on.",
  waiting_for_google_results: "Started. Google results take about a minute. Press Check progress shortly.",
  waiting_for_backlinks: "Google results in. Backlinks are being pulled. Press Check progress shortly.",
  done: "Run finished.",
};

function StatusButton({ id, status, label, filter }: { id: string; status: string; label: string; filter?: string }) {
  return (
    <form method="post" action="/api/admin/backlinks">
      <input type="hidden" name="op" value="status" />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      {filter && <input type="hidden" name="filter_country" value={filter} />}
      <button type="submit" className="btn-secondary !px-3 !py-1.5 text-xs">
        {label}
      </button>
    </form>
  );
}

function ProspectCard({ p, countryName, filter }: { p: BacklinkProspect; countryName: string; filter?: string }) {
  return (
    <li className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-slate-400">
            {countryName} · {KIND_LABEL[p.kind]} · score {p.score}
            {p.status === "doing" ? " · in progress" : ""}
          </p>
          <a href={`https://${p.domain}`} target="_blank" rel="noopener noreferrer" className="prose-link mt-1 block break-all text-lg font-semibold">
            {p.domain}
          </a>
          <p className="mt-2 text-sm text-slate-200">{p.action}</p>
          <p className="mt-1 text-xs text-slate-500">Links to: {p.competitors.join(", ")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {p.status === "new" && <StatusButton id={p.id} status="doing" label="Started" filter={filter} />}
          <StatusButton id={p.id} status="done" label="Done" filter={filter} />
          <StatusButton id={p.id} status="skipped" label="Skip" filter={filter} />
        </div>
      </div>
      {p.draft_body && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-brand-300">Show the draft message</summary>
          <p className="mt-2 text-sm text-slate-300">Subject: {p.draft_subject}</p>
          <textarea readOnly rows={9} defaultValue={p.draft_body} className="input mt-2 w-full font-mono text-xs" />
        </details>
      )}
    </li>
  );
}

export default async function BacklinksPage({ searchParams = {} }: { searchParams?: Search }) {
  const session = await getAdminSession();
  if (!session || !can(session, "dispatch")) redirect("/admin");
  const { prospects, countries, jobs, competitors, error } = await load();
  const configured = isApifyConfigured();
  const filter = searchParams.country;
  const nameOf = (code: string) => countries.find((c) => c.code === code)?.name ?? code.toUpperCase();

  const open = prospects.filter((p) => p.status === "new" || p.status === "doing");
  const visible = open.filter((p) => !filter || p.country_code === filter);
  const startHere = visible.slice(0, 10);
  const rest = visible.slice(10, 200);
  const doneCount = prospects.filter((p) => p.status === "done").length;
  const running = jobs.find((j) => j.status === "serp_running" || j.status === "links_running");
  const spent30 = jobs
    .filter((j) => Date.now() - Date.parse(j.created_at) < 30 * 86_400_000)
    .reduce((sum, j) => sum + Number(j.cost_usd ?? 0), 0);

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="backlinks" title="Backlinks" />
      <p className="mt-3 max-w-3xl text-sm text-slate-400">
        Every week the radar checks who ranks on Google for drone services in {COUNTRIES_PER_RUN} countries, pulls the websites
        that link to them, drops spam and sites that already link to us, and lists the rest here with what to do. Nothing is sent
        for you: Google penalises bought links and automatic submissions, so each step is done by a person.
      </p>

      {error && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}. Run supabase/backlink-radar-2026-12-04.sql in Supabase if the tables are missing.
        </p>
      )}
      {!configured && (
        <p role="alert" className="mt-6 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          Not switched on yet: add APIFY_TOKEN in Vercel (Settings, Environment Variables), then redeploy.
        </p>
      )}
      {(searchParams.step || searchParams.error || searchParams.added_country) && (
        <div role="status" className="mt-6 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-200">
          {searchParams.step && <p>{STEP_TEXT[searchParams.step] ?? searchParams.step}{searchParams.added ? ` ${searchParams.added} new websites added.` : ""}</p>}
          {searchParams.added_country && <p>Country {searchParams.added_country.toUpperCase()} added. It runs in the next free slot.</p>}
          {searchParams.error && <p className="text-red-300">Error: {searchParams.error}</p>}
        </div>
      )}

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-white">Start here</h2>
            <p className="mt-1 text-sm text-slate-400">
              The 10 best open websites{filter ? ` in ${nameOf(filter)}` : ""}, strongest first. Do the top one, press Done, repeat.
              {" "}{open.length} open · {doneCount} done.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <a href="/admin/backlinks" className={`btn-secondary !px-3 !py-1.5 ${!filter ? "!border-brand-500 !text-white" : ""}`}>
              All
            </a>
            {countries.map((c) => (
              <a
                key={c.code}
                href={`/admin/backlinks?country=${c.code}`}
                className={`btn-secondary !px-3 !py-1.5 ${filter === c.code ? "!border-brand-500 !text-white" : ""}`}
              >
                {c.name} ({open.filter((p) => p.country_code === c.code).length})
              </a>
            ))}
          </div>
        </div>
        {startHere.length === 0 ? (
          <p className="card mt-4 p-5 text-sm text-slate-300">
            Nothing in the queue yet. The first run fills it within two days of switching on, or press Run now below.
          </p>
        ) : (
          <ol className="mt-4 space-y-3">
            {startHere.map((p) => (
              <ProspectCard key={p.id} p={p} countryName={nameOf(p.country_code)} filter={filter} />
            ))}
          </ol>
        )}
        {rest.length > 0 && (
          <details className="mt-6">
            <summary className="cursor-pointer text-sm text-brand-300">Show the next {rest.length}</summary>
            <ol className="mt-3 space-y-3">
              {rest.map((p) => (
                <ProspectCard key={p.id} p={p} countryName={nameOf(p.country_code)} filter={filter} />
              ))}
            </ol>
          </details>
        )}
      </section>

      <section className="mt-10 grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <p className="text-lg font-semibold text-white">Runs</p>
          <p className="mt-1 text-sm text-slate-400">
            Automatic every {RUN_EVERY_DAYS} days, {COUNTRIES_PER_RUN} countries at a time (oldest first). About $
            {ESTIMATED_RUN_COST_USD.toFixed(2)} of Apify credit per run; the free plan gives $5 a month. Spent in the last 30 days: $
            {spent30.toFixed(2)}.
          </p>
          {running && (
            <p className="mt-3 text-sm text-amber-200">
              In progress: {running.countries.map(nameOf).join(" and ")} ({running.status === "serp_running" ? "Google results" : "backlinks"}).
            </p>
          )}
          <form method="post" action="/api/admin/backlinks" className="mt-4 flex flex-wrap items-end gap-2">
            <label className="text-sm text-slate-300">
              Country
              <select name="country" className="input mt-1" defaultValue="">
                <option value="">Next {COUNTRIES_PER_RUN} due</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" name="op" value="run" className="btn-primary" disabled={!configured || Boolean(running)}>
              Run now
            </button>
            <button type="submit" name="op" value="check" className="btn-secondary" disabled={!configured}>
              Check progress
            </button>
          </form>
          <ul className="mt-4 space-y-1 text-xs text-slate-400">
            {jobs.map((j) => (
              <li key={j.id}>
                {new Date(j.created_at).toLocaleDateString("en-GB")} · {j.countries.map(nameOf).join(", ")} · {j.status}
                {j.added != null ? ` · ${j.added} new` : ""} · ${Number(j.cost_usd).toFixed(2)}
                {j.error ? ` · ${j.error}` : ""}
              </li>
            ))}
          </ul>
        </div>

        <div className="card p-5">
          <p className="text-lg font-semibold text-white">Countries and competitors</p>
          <ul className="mt-3 space-y-2 text-sm">
            {countries.map((c) => {
              const rivals = competitors.filter((r) => r.country_code === c.code).map((r) => r.domain);
              return (
                <li key={c.code} className="text-slate-300">
                  <span className="font-semibold text-white">{c.name}</span>
                  <span className="text-slate-500">
                    {" "}· last checked {c.last_run_at ? new Date(c.last_run_at).toLocaleDateString("en-GB") : "never"}
                  </span>
                  {rivals.length > 0 && <span className="block text-xs text-slate-400">Competitors: {rivals.join(", ")}</span>}
                </li>
              );
            })}
          </ul>
          <form method="post" action="/api/admin/backlinks" className="mt-5 grid gap-2">
            <input type="hidden" name="op" value="add_country" />
            <p className="text-sm font-semibold text-white">Add a country</p>
            <div className="grid grid-cols-[5rem_1fr] gap-2">
              <input name="code" placeholder="eg" maxLength={2} className="input" aria-label="Two-letter country code" />
              <input name="name" placeholder="Egypt" className="input" aria-label="Country name" />
            </div>
            <textarea
              name="queries"
              rows={3}
              className="input"
              placeholder={"hire a drone pilot egypt\ndrone services egypt\ndrone photography cairo"}
              aria-label="Up to 3 Google searches, one per line"
            />
            <button type="submit" className="btn-secondary justify-self-start">
              Add country
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
