import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import {
  ACTION_LABELS,
  AI_WORKER_ITEMS,
  type ActivityEntry,
  CHANNELS,
  ITEM_LABELS,
  fieldLabel,
  isMoneyField,
  showValue,
} from "@/lib/activity";
import { can, getAdminSession, homePathFor } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Activity log",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 50;

const ERRORS: Record<string, string> = {
  fields: "Not recorded. Fill in every box except the link.",
  future: "Not recorded. The time is in the future. Use UTC.",
  link: "Not recorded. The link must start with https://",
  contact: "Not recorded. Leave out email addresses and phone numbers: write a name or page name.",
  save: "Not recorded. The log could not be saved. Try again in a minute.",
};

/** Everyone who is not a team member. Team members are listed by name. */
const ACTOR_TYPES: Record<string, string> = {
  owner: "Owner",
  pilot: "Any pilot",
  client: "Any client",
  visitor: "Website visitors",
  system: "Automatic jobs and AI agents",
  database: "Changed directly in the database",
};

const ACTION_STYLES: Record<ActivityEntry["action"], string> = {
  created: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  changed: "border-brand-500/40 bg-brand-500/10 text-brand-200",
  removed: "border-red-500/40 bg-red-500/10 text-red-200",
  signed_in: "border-slate-700 bg-slate-800 text-slate-300",
  reported: "border-amber-500/40 bg-amber-500/10 text-amber-200",
};

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium", timeZone: "UTC" }).format(
    new Date(value),
  );
}

type Search = Partial<Record<"who" | "type" | "about" | "before" | "done" | "error", string>>;

export default async function ActivityPage({ searchParams }: { searchParams?: Search }) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  if (!can(session, "activity")) redirect(homePathFor(session.role));
  const seesAll = can(session, "activityAll");

  const text = (key: keyof Search) => (typeof searchParams?.[key] === "string" ? searchParams[key]!.trim() : "");
  const types = seesAll ? Object.keys(ITEM_LABELS) : AI_WORKER_ITEMS;
  const type = types.includes(text("type")) ? text("type") : "";
  const who = text("who");
  // Only plain characters: this goes into a database filter.
  const about = text("about").replace(/[^\p{L}\p{N} _-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  const before = /^\d{1,18}$/.test(text("before")) ? text("before") : "";

  let entries: ActivityEntry[] = [];
  let team: { id: string; name: string }[] = [];
  let loadError = false;
  try {
    const supabase = getServiceClient();
    let query = supabase.from("activity_log").select("*").order("id", { ascending: false }).limit(PAGE_SIZE + 1);
    if (type) query = query.eq("item_type", type);
    else if (!seesAll) query = query.in("item_type", AI_WORKER_ITEMS);
    if (/^[0-9a-f-]{36}$/i.test(who)) query = query.eq("actor_type", "admin").eq("actor_id", who);
    else if (who in ACTOR_TYPES) query = query.eq("actor_type", who);
    if (about) {
      query = query.or(
        `item_label.ilike."%${about}%",actor_name.ilike."%${about}%",item_id.eq."${about}",job_id.eq."${about}",pilot_id.eq."${about}",actor_id.eq."${about}"`,
      );
    }
    if (before) query = query.lt("id", before);
    const [log, members] = await Promise.all([query, supabase.from("admin_users").select("id, name").order("name")]);
    if (log.error) {
      loadError = true;
      console.error("[activity] could not load the log", log.error.message);
    }
    entries = (log.data ?? []) as ActivityEntry[];
    team = members.data ?? [];
  } catch {
    loadError = true;
  }
  const hasOlder = entries.length > PAGE_SIZE;
  entries = entries.slice(0, PAGE_SIZE);

  const link = (extra: Search) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ who, type, about, ...extra })) if (value) params.set(key, value);
    const query = params.toString();
    return `/admin/activity${query ? `?${query}` : ""}`;
  };
  const error = searchParams?.error ? ERRORS[searchParams.error] : undefined;

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="activity" title="Activity log" />
      <p className="mt-3 max-w-3xl text-sm text-slate-400">
        Who added, changed or removed something, and when. Nobody can edit or delete an entry from this website.
        Contact details, passwords and private links are never copied here: the log only says that they changed.
        {!seesAll && " You see jobs, leads and pilots. Money, team, client and dispute entries are for managers."}
      </p>
      {can(session, "reportMessages") && (
        <a href="#record" className="btn-secondary mt-4 !px-4 !py-2 lg:hidden">
          Record a message sent elsewhere
        </a>
      )}

      {searchParams?.done === "recorded" && (
        <p role="status" className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          Recorded.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}
      {loadError && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          Could not load the log. If it has not been switched on yet, run supabase/activity-log-2026-12-24.sql in
          Supabase.
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="min-w-0">
          <form method="get" action="/admin/activity" className="card grid gap-4 p-4 sm:grid-cols-3">
            <div>
              <label htmlFor="who" className="label">
                Who
              </label>
              <select id="who" name="who" defaultValue={who} className="input">
                <option value="">Everyone</option>
                {team.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
                {Object.entries(ACTOR_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="type" className="label">
                What
              </label>
              <select id="type" name="type" defaultValue={type} className="input">
                <option value="">Everything</option>
                {types.map((value) => (
                  <option key={value} value={value}>
                    {ITEM_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="about" className="label">
                Job, lead or pilot
              </label>
              <input id="about" name="about" defaultValue={about} className="input" placeholder="S5-1 or a name" />
            </div>
            <div className="flex gap-2 sm:col-span-3">
              <button type="submit" className="btn-primary !px-4 !py-2">
                Show
              </button>
              {(who || type || about || before) && (
                <a href="/admin/activity" className="btn-secondary !px-4 !py-2">
                  Clear
                </a>
              )}
            </div>
          </form>

          {entries.length === 0 && !loadError ? (
            <p className="card mt-5 p-6 text-sm text-slate-400">Nothing here yet.</p>
          ) : (
            <ul className="mt-5 space-y-3">
              {entries.map((entry) => {
                const fields = Object.entries(entry.changes ?? {}).filter(([field]) => seesAll || !isMoneyField(field));
                const same = entry.item_type === "message" ? entry.job_id : entry.item_id;
                return (
                  <li key={entry.id} className="card p-4 text-sm">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={`badge ${ACTION_STYLES[entry.action]}`}>{ACTION_LABELS[entry.action]}</span>
                      <span className="font-semibold text-white">{ITEM_LABELS[entry.item_type] ?? entry.item_type}</span>
                      <span className="text-xs text-slate-500">{formatDate(entry.at)} UTC</span>
                    </div>
                    {entry.item_label && <p className="mt-1 break-words text-slate-200">{entry.item_label}</p>}
                    <p className="mt-1 text-slate-400">
                      {entry.action === "reported"
                        ? `Reported by ${entry.actor_name}, not seen by this website`
                        : entry.actor_type === "database"
                          ? entry.actor_name
                          : `By ${entry.actor_name}`}
                    </p>
                    {fields.length > 0 && (
                      <details className="mt-2" open={entry.action === "changed" && fields.length <= 4}>
                        <summary className="cursor-pointer text-xs text-slate-400">
                          {fields.length === 1 ? "1 detail" : `${fields.length} details`}
                        </summary>
                        <dl className="mt-2 space-y-1.5">
                          {fields.map(([field, change]) => (
                            <div key={field} className="break-words">
                              <dt className="inline text-slate-500">{fieldLabel(field)}: </dt>
                              <dd className="inline whitespace-pre-line text-slate-200">
                                {change.hidden ? (
                                  <span className="text-slate-400">
                                    {entry.action === "changed" ? "changed, not shown" : "not shown"}
                                  </span>
                                ) : entry.action === "changed" ? (
                                  <>
                                    <span className="text-slate-400">{showValue(change.before)}</span> → {showValue(change.after)}
                                  </>
                                ) : (
                                  showValue(change.after ?? change.before)
                                )}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </details>
                    )}
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      {same && (
                        <a href={link({ about: same, type: "", who: "" })} className="text-brand-300 underline underline-offset-2">
                          Everything about this
                        </a>
                      )}
                      {entry.job_id && entry.job_id !== same && (
                        <a href={link({ about: entry.job_id, type: "", who: "" })} className="text-brand-300 underline underline-offset-2">
                          Everything about the job
                        </a>
                      )}
                      {entry.pilot_id && entry.pilot_id !== same && (
                        <a href={link({ about: entry.pilot_id, type: "", who: "" })} className="text-brand-300 underline underline-offset-2">
                          Everything about the pilot
                        </a>
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          {hasOlder && (
            <a href={link({ before: String(entries[entries.length - 1].id) })} className="btn-secondary mt-5 !px-4 !py-2">
              Older entries
            </a>
          )}
        </section>

        {can(session, "reportMessages") && (
          <aside>
            <form id="record" method="post" action="/api/admin/activity" className="card p-5">
              <h2 className="text-lg font-semibold text-white">Record a message sent elsewhere</h2>
              <p className="mt-1 text-xs text-slate-400">
                For comments, emails and messages sent outside this website. One entry for each message. It cannot be
                changed afterwards: to correct one, add another.
              </p>
              <label htmlFor="lead" className="label mt-4">
                Lead number
              </label>
              <input id="lead" name="lead" className="input" required maxLength={60} placeholder="S5-1" />
              <label htmlFor="who-to" className="label mt-4">
                Who it went to (name or page, no email or phone)
              </label>
              <input id="who-to" name="who" className="input" required maxLength={120} />
              <label htmlFor="channel" className="label mt-4">
                Where
              </label>
              <select id="channel" name="channel" className="input">
                {CHANNELS.map((channel) => (
                  <option key={channel}>{channel}</option>
                ))}
              </select>
              <label htmlFor="sent_at" className="label mt-4">
                When it was sent (UTC)
              </label>
              <input id="sent_at" name="sent_at" type="datetime-local" className="input" required />
              <label htmlFor="wording" className="label mt-4">
                Exact words sent
              </label>
              <textarea id="wording" name="wording" rows={5} className="input" required maxLength={4000} />
              <label htmlFor="approved" className="label mt-4">
                Who approved it, and when
              </label>
              <input id="approved" name="approved" className="input" required maxLength={200} />
              <label htmlFor="link" className="label mt-4">
                Link to it (optional)
              </label>
              <input id="link" name="link" type="url" className="input" maxLength={1000} />
              <button type="submit" className="btn-primary mt-5 w-full">
                Record it
              </button>
            </form>
          </aside>
        )}
      </div>
    </div>
  );
}
