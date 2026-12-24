import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import JobCallsPanel from "@/components/JobCallsPanel";
import { OTHER_COUNTRIES } from "@/config/countries";
import { MARKET_LIST } from "@/config/markets";
import { can, getAdminSession, homePathFor } from "@/lib/admin-auth";
import {
  type Candidate,
  type FoundJob,
  JOB_STATUSES,
  MATCH_STATUSES,
  CLAIMED_ONLY,
  OPEN_STATUSES,
  TRACKS,
  type Track,
  countryLabel,
  loadCandidates,
  nearbyCandidates,
  toFoundJob,
} from "@/lib/found-jobs";
import { type JobCallPlan, planJobCalls } from "@/lib/job-calls";
import { getJobCalls } from "@/lib/outreach-db";
import { type ReplyWatch, getReplyWatch } from "@/lib/replies";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Found jobs",
  robots: { index: false, follow: false },
};

const MESSAGES: Record<string, string> = {
  added: "Added, with a map position.",
  "added-no-map": "Added, but not placed on the map. Give a town and country so pilots can be matched.",
  saved: "Saved.",
  "saved-no-map": "Saved, but not placed on the map. Give a town and country so pilots can be matched.",
  status: "Status saved.",
  match: "Pilot saved for this job.",
  "pilot-place": "The pilot is now on the map.",
  "calls-on": "Emails to pilots are on. The next ones go out after the next radar scan.",
  "calls-off": "Emails to pilots are off.",
};

const ERRORS: Record<string, string> = {
  fields: "Not saved. Fill in the lead number, who it is and what they need.",
  lead: "Not saved. The lead number can only have letters, numbers and dashes, for example S5-1.",
  exists: "Not saved. That lead number is already in one of the two lists.",
  country: "Not saved. Choose the country and write the town.",
  place: "Not saved. That place could not be found on the map. Try the nearest town.",
  link: "Not saved. The link must start with https://",
  contact: "Not saved. Leave out emails and phone numbers: they stay in the original post.",
  proof: "Not saved. A yes needs proof: paste their exact words, the date and where they said it.",
  claimed: "Not saved. This pilot must claim their profile before they can agree or be sent.",
  "poster-first": "Not saved. The poster must say yes before a pilot's profile is sent.",
  pilot: "Not saved. That pilot was not found.",
  missing: "Not saved. That job was not found.",
  calls: "The switch did not work. Check the line under Emails to pilots, then try again.",
  save: "Not saved. If this page is new, run supabase/found-jobs-2026-12-24.sql in Supabase first.",
};

interface Match {
  id: string;
  lead_id: string;
  pilot_id: string | null;
  prospect_id: string | null;
  distance_km: number | null;
  status: string;
}

function CountrySelect({ id, value }: { id: string; value?: string | null }) {
  return (
    <select id={id} name="country" defaultValue={value ?? ""} className="input">
      <option value="">Not known</option>
      {MARKET_LIST.map((m) => (
        <option key={m.code} value={m.code}>
          {m.name}
        </option>
      ))}
      {OTHER_COUNTRIES.map((c) => (
        <option key={c.code} value={c.code}>
          {c.name}
        </option>
      ))}
    </select>
  );
}

function JobFields({ track, job, prefix }: { track: Track; job?: FoundJob; prefix: string }) {
  const full = track === "full_time";
  const field = (name: string, label: string, value?: string | null, props: Record<string, unknown> = {}) => (
    <div>
      <label htmlFor={`${prefix}-${name}`} className="label">
        {label}
      </label>
      <input id={`${prefix}-${name}`} name={name} defaultValue={value ?? ""} className="input" {...props} />
    </div>
  );
  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      {field("who", full ? "Employer (hidden from pilots)" : "Who posted it (hidden from pilots)", job?.who, { required: true, maxLength: 120 })}
      {field("platform", "Where it was posted", job?.platform, { maxLength: 40, placeholder: "Facebook" })}
      <div className="sm:col-span-2">
        <label htmlFor={`${prefix}-what`} className="label">
          {full ? "Role" : "What they need"}
        </label>
        <textarea id={`${prefix}-what`} name="what" rows={2} defaultValue={job?.what} className="input" required maxLength={1000} />
      </div>
      {field("place", "Town or area", job?.place, { maxLength: 160 })}
      <div>
        <label htmlFor={`${prefix}-country`} className="label">
          Country
        </label>
        <CountrySelect id={`${prefix}-country`} value={job?.country && /^[a-z]{2}$/.test(job.country) ? job.country : ""} />
      </div>
      {field("posted_on", "Date posted", job?.posted_on, { type: "date" })}
      {field("extra", full ? "Requirements" : "When it is needed", full ? job?.requirements : job?.timing, { maxLength: 500 })}
      {field("pay", "Pay", job?.pay, { maxLength: 200 })}
      {field("post_url", "Link to the post", job?.post_url, { type: "url", maxLength: 1000 })}
    </div>
  );
}

function PilotRow({ track, leadId, candidate, distanceKm, match }: {
  track: Track;
  leadId: string;
  candidate: Pick<Candidate, "kind" | "id" | "name" | "city" | "source">;
  distanceKm: number | null;
  match?: Match;
}) {
  const claimed = candidate.kind === "pilot";
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 text-sm">
        <p className="font-medium text-white">
          {candidate.name}{" "}
          <span
            className={`badge ml-1 ${claimed ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-slate-700 bg-slate-800 text-slate-400"}`}
          >
            {claimed ? "Claimed profile" : "Not claimed"}
          </span>
        </p>
        <p className="text-xs text-slate-400">
          {[candidate.city, distanceKm === null ? null : `about ${distanceKm} km away`].filter(Boolean).join(" · ")}
          {candidate.source && /^https?:\/\//.test(candidate.source) && (
            <>
              {" · "}
              <a href={candidate.source} target="_blank" rel="noreferrer" className="text-brand-300 underline underline-offset-2">
                their post
              </a>
            </>
          )}
        </p>
      </div>
      <form method="post" action="/api/admin/found-jobs" className="flex shrink-0 gap-2">
        <input type="hidden" name="action" value="match" />
        <input type="hidden" name="track" value={track} />
        <input type="hidden" name="lead_id" value={leadId} />
        <input type="hidden" name="candidate" value={`${candidate.kind}:${candidate.id}`} />
        <select name="status" defaultValue={match?.status ?? "shortlisted"} className="input !w-auto !py-2" aria-label={`Status for ${candidate.name}`}>
          {Object.entries(MATCH_STATUSES)
            .filter(([value]) => claimed || !CLAIMED_ONLY.includes(value))
            .map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
        </select>
        <button type="submit" className="btn-secondary !px-3 !py-2">
          {match ? "Update" : "Save"}
        </button>
      </form>
    </li>
  );
}

export default async function FoundJobsPage({
  searchParams,
}: {
  searchParams?: { track?: string; show?: string; done?: string; error?: string };
}) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  if (!can(session, "foundJobs")) redirect(homePathFor(session.role));
  const track: Track = searchParams?.track === "full_time" ? "full_time" : "one_off";
  const t = TRACKS[track];
  const past = searchParams?.show === "past";

  let jobs: FoundJob[] = [];
  let candidates: Candidate[] = [];
  let matches: Match[] = [];
  let loadError = false;
  try {
    const supabase = getServiceClient();
    const [jobRows, matchRows, people] = await Promise.all([
      supabase.from(t.table).select("*").order("posted_on", { ascending: false, nullsFirst: false }).limit(500),
      supabase.from("job_matches").select("id, lead_id, pilot_id, prospect_id, distance_km, status").eq("track", track).limit(2000),
      loadCandidates(supabase),
    ]);
    if (jobRows.error || matchRows.error) throw new Error((jobRows.error ?? matchRows.error)?.message);
    jobs = jobRows.data.map((row) => toFoundJob(track, row));
    matches = matchRows.data as Match[];
    candidates = people;
  } catch (error) {
    loadError = true;
    console.error("[found-jobs] could not load", error);
  }
  let calls: { plan: JobCallPlan; watch: ReplyWatch } | null = null;
  let callsError = false;
  if (track === "one_off" && !past && can(session, "settings")) {
    try {
      const supabase = getServiceClient();
      const [plan, watch] = await Promise.all([planJobCalls(supabase, await getJobCalls(supabase)), getReplyWatch(supabase)]);
      calls = { plan, watch };
    } catch (error) {
      callsError = true;
      console.error("[job-calls] could not load", error);
    }
  }
  const isOpen = (job: FoundJob) => OPEN_STATUSES[track].includes(job.status);
  const openCount = jobs.filter(isOpen).length;
  const shown = jobs.filter((job) => isOpen(job) !== past);
  const byKey = new Map(candidates.map((c) => [`${c.kind}:${c.id}`, c]));
  const message = searchParams?.done ? MESSAGES[searchParams.done] : undefined;
  const error = searchParams?.error ? ERRORS[searchParams.error] : undefined;

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="found-jobs" title="Found jobs" />
      <p className="mt-3 max-w-3xl text-sm text-slate-400">
        Jobs found in public posts. None of them is on the website, and pilots cannot see this page.{" "}
        {track === "one_off" &&
          "When job emails are on, pilots near an open job hear about it by email, so only add jobs whose post you have opened, with the date, town and country. "}
        {track === "one_off"
          ? "Contact the poster within 12 hours, with or without a pilot lined up."
          : "Never advertise a vacancy before the employer authorises it in writing, and never charge a pilot for one."}
      </p>

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Job lists">
        {(Object.keys(TRACKS) as Track[]).map((key) => (
          <a
            key={key}
            href={`/admin/found-jobs?track=${key}`}
            aria-current={key === track && !past ? "page" : undefined}
            className={`btn-secondary !px-4 !py-2 ${key === track && !past ? "!border-brand-500 !text-white" : ""}`}
          >
            {TRACKS[key].label}
            {key === track && !loadError ? ` (${openCount})` : ""}
          </a>
        ))}
        <a
          href={`/admin/found-jobs?track=${track}&show=past`}
          aria-current={past ? "page" : undefined}
          className={`btn-secondary !px-4 !py-2 ${past ? "!border-brand-500 !text-white" : ""}`}
        >
          Finished
        </a>
      </nav>

      {message && (
        <p role="status" className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          {message}
        </p>
      )}
      {(error || loadError) && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error ?? "Could not load the jobs. If this page is new, run supabase/found-jobs-2026-12-24.sql in Supabase first."}
        </p>
      )}

      {calls && <JobCallsPanel {...calls} />}
      {callsError && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          Could not load the emails to pilots. If this is new, run supabase/job-calls-2026-12-24.sql in Supabase first.
        </p>
      )}

      {!loadError && shown.length === 0 && <p className="card mt-6 p-6 text-sm text-slate-400">Nothing here.</p>}
      <div className="mt-6 space-y-5">
        {shown.map((job) => {
          const saved = matches.filter((m) => m.lead_id === job.lead_id);
          const savedKeys = new Set(saved.map((m) => (m.pilot_id ? `pilot:${m.pilot_id}` : `prospect:${m.prospect_id}`)));
          const near = nearbyCandidates(job, candidates).filter(({ candidate }) => !savedKeys.has(`${candidate.kind}:${candidate.id}`));
          return (
            <article key={job.lead_id} id={job.lead_id} className="card scroll-mt-24 p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="badge border-slate-700 bg-slate-800 text-slate-300">{job.lead_id}</span>
                <span>{JOB_STATUSES[track][job.status] ?? job.status}</span>
                {job.posted_on && <span>· posted {job.posted_on}</span>}
                {job.platform && <span>· {job.platform}</span>}
              </div>
              <h2 className="mt-2 text-lg font-semibold text-white">{job.what}</h2>
              <p className="mt-1 text-sm text-slate-300">
                {[job.place, countryLabel(job.country)].filter(Boolean).join(", ") || "Place not stated"}
                {(job.timing ?? job.requirements) ? ` · ${job.timing ?? job.requirements}` : ""}
                {job.pay ? ` · ${job.pay}` : ""}
              </p>
              <p className="mt-1 text-sm text-slate-400">
                {job.who} (hidden from pilots)
                {job.post_url && /^https?:\/\//.test(job.post_url) && (
                  <>
                    {" · "}
                    <a href={job.post_url} target="_blank" rel="noreferrer" className="text-brand-300 underline underline-offset-2">
                      open the post
                    </a>
                  </>
                )}
              </p>
              {job.proof && <p className="mt-2 whitespace-pre-line text-sm text-emerald-200">Their yes: {job.proof}</p>}

              <h3 className="mt-4 text-sm font-semibold text-white">Pilots nearby</h3>
              {saved.length === 0 && near.length === 0 && (
                <p className="mt-1 text-sm text-slate-400">
                  {job.latitude === null ? "Not on the map yet. Add the town and country below." : "Nobody we know covers this area yet."}
                </p>
              )}
              <ul className="divide-y divide-slate-800">
                {saved.map((m) => {
                  const kind = m.pilot_id ? ("pilot" as const) : ("prospect" as const);
                  const id = (m.pilot_id ?? m.prospect_id)!;
                  const person = byKey.get(`${kind}:${id}`) ?? { kind, id, name: "No longer listed", city: null, source: null };
                  return <PilotRow key={m.id} track={track} leadId={job.lead_id} candidate={person} distanceKm={m.distance_km} match={m} />;
                })}
                {near.map(({ candidate, distanceKm }) => (
                  <PilotRow key={`${candidate.kind}:${candidate.id}`} track={track} leadId={job.lead_id} candidate={candidate} distanceKm={distanceKm} />
                ))}
              </ul>

              <details className="mt-4 border-t border-slate-800 pt-4">
                <summary className="cursor-pointer text-sm font-medium text-brand-300">Change status</summary>
                <form method="post" action="/api/admin/found-jobs" className="mt-3 space-y-3">
                  <input type="hidden" name="action" value="status" />
                  <input type="hidden" name="track" value={track} />
                  <input type="hidden" name="lead_id" value={job.lead_id} />
                  <select name="status" defaultValue={job.status} className="input" aria-label={`Status of ${job.lead_id}`}>
                    {Object.entries(JOB_STATUSES[track]).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <label htmlFor={`${job.lead_id}-proof`} className="label">
                    For a yes: their exact words, the date and where they said it
                  </label>
                  <textarea id={`${job.lead_id}-proof`} name="proof" rows={2} defaultValue={job.proof ?? ""} className="input" maxLength={1000} />
                  <button type="submit" className="btn-secondary !px-4 !py-2">
                    Save status
                  </button>
                </form>
              </details>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-medium text-brand-300">Correct the details</summary>
                <form method="post" action="/api/admin/found-jobs">
                  <input type="hidden" name="action" value="edit" />
                  <input type="hidden" name="track" value={track} />
                  <input type="hidden" name="lead_id" value={job.lead_id} />
                  <JobFields track={track} job={job} prefix={job.lead_id} />
                  <button type="submit" className="btn-secondary mt-4 !px-4 !py-2">
                    Save details
                  </button>
                </form>
              </details>
            </article>
          );
        })}
      </div>

      <section className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <form id="add" method="post" action="/api/admin/found-jobs" className="card p-5">
          <h2 className="text-lg font-semibold text-white">
            {track === "one_off" ? "Add a one-off job" : "Add a full-time vacancy"}
          </h2>
          <input type="hidden" name="action" value="add" />
          <input type="hidden" name="track" value={track} />
          <label htmlFor="new-lead" className="label mt-4">
            Lead number
          </label>
          <input id="new-lead" name="lead_id" className="input" required maxLength={40} placeholder="S60-1" />
          <JobFields track={track} prefix="new" />
          <button type="submit" className="btn-primary mt-5">
            Add it
          </button>
        </form>
        <form id="pilot-place" method="post" action="/api/admin/found-jobs" className="card self-start p-5">
          <h2 className="text-lg font-semibold text-white">Put a pilot on the map</h2>
          <p className="mt-1 text-xs text-slate-400">For private profiles nobody has claimed yet. Only write a place the pilot stated.</p>
          <input type="hidden" name="action" value="pilot_place" />
          <input type="hidden" name="track" value={track} />
          <label htmlFor="pilot-lead" className="label mt-4">
            The pilot&apos;s lead number
          </label>
          <input id="pilot-lead" name="lead_id" className="input" required maxLength={40} placeholder="S1-16" />
          <label htmlFor="pilot-town" className="label mt-4">
            Town
          </label>
          <input id="pilot-town" name="place" className="input" required maxLength={120} />
          <label htmlFor="pilot-country" className="label mt-4">
            Country
          </label>
          <CountrySelect id="pilot-country" />
          <button type="submit" className="btn-secondary mt-5 w-full">
            Save place
          </button>
        </form>
      </section>
    </div>
  );
}
