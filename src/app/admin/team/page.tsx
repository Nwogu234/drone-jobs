import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { ROLE_LABELS, TEAM_FLASH_COOKIE, getAdminSession, homePathFor, can } from "@/lib/admin-auth";
import { absoluteUrl } from "@/config/site";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin team",
  robots: { index: false, follow: false },
};

interface Member {
  id: string;
  created_at: string;
  email: string;
  name: string;
  role: "management" | "worker" | "ai_worker";
  is_active: boolean;
  last_login_at: string | null;
}

const MESSAGES: Record<string, string> = {
  added: "Added. Send them the sign-in details below.",
  reset: "New password made. Their old password and any open sessions stopped working.",
  role: "Role changed. They need to sign in again.",
  deactivated: "Access paused. They were signed out.",
  activated: "Access turned back on.",
  deleted: "Removed from the team.",
};

const ERRORS: Record<string, string> = {
  fields: "Fill in a name, a valid email and a role.",
  exists: "Someone on the team already uses that email.",
  save: "Could not save that. Check the team tables are set up in Supabase (supabase/admin-team-and-radar.sql, then supabase/activity-log-2026-12-24.sql for the AI Worker role).",
  missing: "That person is no longer on the team.",
  form: "Something went wrong with that form. Try again.",
};

const ABILITIES: { label: string; lord: boolean; management: boolean; worker: boolean; ai: boolean }[] = [
  { label: "Job Radar: copy replies, mark posts done", lord: true, management: true, worker: true, ai: true },
  { label: "Job Radar follow-ups: answer replies to our comments", lord: true, management: true, worker: true, ai: true },
  { label: "Read the worker handbook", lord: true, management: true, worker: true, ai: true },
  { label: "Found jobs: add, correct, match pilots by area", lord: true, management: true, worker: false, ai: true },
  { label: "Activity log: jobs, leads and pilots", lord: true, management: true, worker: false, ai: true },
  { label: "Activity log: money, team, clients and disputes", lord: true, management: true, worker: false, ai: false },
  { label: "Record a message sent on another website", lord: true, management: true, worker: false, ai: true },
  { label: "Sending domains: check blacklists, retire a blacklisted domain", lord: true, management: true, worker: true, ai: false },
  { label: "Add or remove sending domains", lord: true, management: true, worker: false, ai: false },
  { label: "Assign radar posts and check workers' work", lord: true, management: true, worker: false, ai: false },
  { label: "Edit the handbook: jobs, rules, guides, screenshots", lord: true, management: true, worker: false, ai: false },
  { label: "Job briefs, pilots and dispatch", lord: true, management: true, worker: false, ai: false },
  { label: "Credit refunds for fake leads", lord: true, management: true, worker: false, ai: false },
  { label: "Money: Stripe, credit pricing, packs", lord: true, management: false, worker: false, ai: false },
  { label: "Settings and adding or removing admins", lord: true, management: false, worker: false, ai: false },
];

function formatDate(value: string | null): string {
  if (!value) return "Never";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(
    new Date(value),
  );
}

function readFlash(): { name: string; email: string; password: string } | null {
  const raw = cookies().get(TEAM_FLASH_COOKIE)?.value;
  if (!raw) return null;
  try {
    return JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export default async function TeamPage({
  searchParams,
}: {
  searchParams?: { done?: string; error?: string };
}) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  if (!can(session, "team")) redirect(homePathFor(session.role));

  let members: Member[] = [];
  let loadError: string | null = null;
  try {
    const { data, error } = await getServiceClient()
      .from("admin_users")
      .select("id, created_at, email, name, role, is_active, last_login_at")
      .order("created_at", { ascending: true });
    if (error) loadError = error.message;
    members = (data ?? []) as Member[];
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load the team.";
  }

  const flash = searchParams?.done === "added" || searchParams?.done === "reset" ? readFlash() : null;
  const message = searchParams?.done ? MESSAGES[searchParams.done] : undefined;
  const error = searchParams?.error ? ERRORS[searchParams.error] : undefined;

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="team" title="Team" />

      {message && (
        <p role="status" className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          {message}
        </p>
      )}
      {(error || loadError) && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error ?? `Could not load the team: ${loadError}`}
        </p>
      )}

      {flash && (
        <div className="card mt-6 border-brand-500/50 p-5">
          <p className="text-sm font-semibold text-white">Sign-in details for {flash.name}</p>
          <p className="mt-1 text-xs text-slate-400">
            Shown once. You don&apos;t need to send it: on the sign-in page they can press &quot;Email me a sign-in link&quot; and
            choose their own password. Never post a password in a group or a Slack channel.
          </p>
          <textarea
            readOnly
            rows={4}
            className="input mt-3 font-mono text-sm"
            aria-label="Sign-in details"
            value={`Sign in at: ${absoluteUrl("/admin")}\nEmail: ${flash.email}\nPassword: ${flash.password}`}
          />
        </div>
      )}

      <section className="mt-10">
        <h2 className="section-title">People</h2>
        <p className="mt-1 text-sm text-slate-400">
          You are the Lord admin. You sign in with the main admin password, and nobody on this list can change or
          remove you.
        </p>
        {members.length === 0 ? (
          <p className="card mt-5 p-6 text-sm text-slate-400">No team members yet. Add your first one below.</p>
        ) : (
          <ul className="mt-5 space-y-3">
            {members.map((member) => (
              <li key={member.id} className="card flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="text-sm">
                  <p className="font-semibold text-white">
                    {member.name}
                    {!member.is_active && (
                      <span className="badge ml-2 border-slate-700 bg-slate-800 text-slate-400">Paused</span>
                    )}
                  </p>
                  <p className="text-slate-400">
                    {member.email} · {ROLE_LABELS[member.role]}
                  </p>
                  <p className="text-xs text-slate-500">Last sign-in: {formatDate(member.last_login_at)} UTC</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <form method="post" action="/api/admin/team" className="flex gap-2">
                    <input type="hidden" name="action" value="role" />
                    <input type="hidden" name="id" value={member.id} />
                    <select name="role" defaultValue={member.role} className="input !w-auto !py-2" aria-label="Role">
                      <option value="worker">Worker admin</option>
                      <option value="ai_worker">AI Worker (Muse)</option>
                      <option value="management">Management admin</option>
                    </select>
                    <button type="submit" className="btn-secondary !px-3 !py-2">
                      Change
                    </button>
                  </form>
                  <form method="post" action="/api/admin/team">
                    <input type="hidden" name="action" value="reset" />
                    <input type="hidden" name="id" value={member.id} />
                    <button type="submit" className="btn-secondary !px-3 !py-2">
                      New password
                    </button>
                  </form>
                  <form method="post" action="/api/admin/team">
                    <input type="hidden" name="action" value={member.is_active ? "deactivate" : "activate"} />
                    <input type="hidden" name="id" value={member.id} />
                    <button type="submit" className="btn-secondary !px-3 !py-2">
                      {member.is_active ? "Pause access" : "Turn access on"}
                    </button>
                  </form>
                  {!member.is_active && (
                    <form method="post" action="/api/admin/team">
                      <input type="hidden" name="action" value="delete" />
                      <input type="hidden" name="id" value={member.id} />
                      <button type="submit" className="btn-secondary !px-3 !py-2 !text-red-300">
                        Remove
                      </button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10 grid gap-6 lg:grid-cols-2">
        <form method="post" action="/api/admin/team" className="card p-5">
          <h2 className="text-lg font-semibold text-white">Add someone</h2>
          <input type="hidden" name="action" value="add" />
          <label htmlFor="member-name" className="label mt-4">
            Name
          </label>
          <input id="member-name" name="name" className="input" required maxLength={80} />
          <label htmlFor="member-email" className="label mt-4">
            Email
          </label>
          <input id="member-email" name="email" type="email" className="input" required maxLength={160} />
          <label htmlFor="member-role" className="label mt-4">
            Role
          </label>
          <select id="member-role" name="role" className="input" defaultValue="worker">
            <option value="worker">Worker admin</option>
            <option value="ai_worker">AI Worker (Muse)</option>
            <option value="management">Management admin</option>
          </select>
          <button type="submit" className="btn-primary mt-5 w-full">
            Add and make a password
          </button>
        </form>

        <div className="card overflow-x-auto p-5">
          <h2 className="text-lg font-semibold text-white">Who can do what</h2>
          <table className="mt-4 w-full min-w-[28rem] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 font-semibold"> </th>
                <th className="py-2 pr-3 font-semibold">Lord</th>
                <th className="py-2 pr-3 font-semibold">Management</th>
                <th className="py-2 pr-3 font-semibold">Worker</th>
                <th className="py-2 font-semibold">AI Worker</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {ABILITIES.map((row) => (
                <tr key={row.label}>
                  <td className="py-2 pr-3 text-slate-300">{row.label}</td>
                  {[row.lord, row.management, row.worker, row.ai].map((yes, i) => (
                    <td key={i} className={yes ? "py-2 text-emerald-300" : "py-2 text-slate-600"}>
                      {yes ? "Yes" : "No"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
