import { JOB_CALL_DAILY_LIMIT } from "@/config/job-calls";
import { type JobCallPlan, callParagraphs } from "@/lib/job-calls";
import type { ReplyWatch } from "@/lib/replies";

/** Owner only: the switch for emails about found jobs, and exactly who would get one next. */
export default function JobCallsPanel({ plan, watch }: { plan: JobCallPlan; watch: ReplyWatch }) {
  const { setting } = plan;
  const people = [
    ...plan.pilots.map((c) => ({ key: c.to.id, name: c.to.business_name, kind: "Signed up", jobs: c.jobs })),
    ...plan.prospects.map((c) => ({ key: c.to.id, name: c.to.business_name, kind: "No profile yet", jobs: c.jobs })),
  ];
  const checked = watch.checkedAt
    ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(watch.checkedAt))
    : null;
  return (
    <section id="job-emails" className="card mt-6 scroll-mt-24 p-5">
      <h2 className="text-lg font-semibold text-white">Emails to pilots near a job</h2>
      <p className="mt-1 text-sm text-slate-300">
        {setting.mode === "off"
          ? "Off. No pilot is emailed about these jobs."
          : setting.detail === "job"
            ? "On. Pilots are told what the job is straight away, never who posted it."
            : "On. Pilots are told there is work in their area, and what the job is once the poster says yes."}
      </p>
      <form method="post" action="/api/admin/job-calls" className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="calls-detail" className="label">
            Before the poster says yes, tell pilots
          </label>
          <select id="calls-detail" name="detail" defaultValue={setting.detail} className="input !w-auto">
            <option value="area">Only that there is work in the area</option>
            <option value="job">What the job is, without the name</option>
          </select>
        </div>
        <button type="submit" name="mode" value="on" className="btn-primary">
          {setting.mode === "on" ? "Save" : "Switch on"}
        </button>
        {setting.mode === "on" && (
          <button type="submit" name="mode" value="off" className="btn-secondary">
            Switch off
          </button>
        )}
      </form>

      <h3 className="mt-5 text-sm font-semibold text-white">
        {people.length === 0
          ? "Nobody is due an email right now."
          : `${people.length} ${people.length === 1 ? "pilot" : "pilots"} ${setting.mode === "on" ? "due an email" : "would get an email if this were on"}`}
      </h3>
      {plan.prospects.length > 0 && (
        <p className="mt-1 text-sm text-slate-400">Pilots with no profile yet get one job email in total, at most {JOB_CALL_DAILY_LIMIT} pilots a day.</p>
      )}
      {people.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-800">
          {people.map((person) => (
            <li key={person.key} className="py-3 text-sm">
              <p className="text-white">
                <span className="font-medium">{person.name}</span>
                <span className="text-slate-400">
                  {" "}
                  · {person.kind} · {person.jobs.map(({ job, distanceKm }) => `${job.lead_id}, about ${distanceKm} km`).join(" · ")}
                </span>
              </p>
              <p className="mt-1 text-slate-400">{callParagraphs(person.jobs.map(({ job }) => job)).join(" ")}</p>
            </li>
          ))}
        </ul>
      )}
      <p className={`mt-4 border-t border-slate-800 pt-4 text-sm ${watch.error ? "text-red-200" : "text-slate-400"}`}>
        {watch.error
          ? `Reply alerts are failing: ${watch.error}`
          : checked
            ? `You are emailed when a pilot replies. Last checked ${checked}.`
            : "Replies from pilots have not been checked yet."}
      </p>
    </section>
  );
}
