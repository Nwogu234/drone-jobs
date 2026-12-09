import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { type AdminPermission, ROLE_LABELS, can, getAdminSession } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My admin profile",
  robots: { index: false, follow: false },
};

const ABILITY_LABELS: [AdminPermission, string][] = [
  ["radar", "Job Radar: copy replies, mark posts done"],
  ["domains", "Sending domains: check blacklists, retire a domain"],
  ["dispatch", "Job briefs, pilots and dispatch"],
  ["refunds", "Credit refunds for fake leads"],
  ["manageWorkers", "Assign radar posts and check workers' work"],
  ["editHandbook", "Edit the handbook"],
  ["agents", "AI agents page"],
  ["team", "Add, change and remove admins"],
  ["money", "Money: Stripe, credit pricing, packs"],
  ["settings", "Site settings and approving account closures"],
];

const MESSAGES: Record<string, string> = { name: "Name saved." };
const ERRORS: Record<string, string> = {
  name: "Enter a name of at least 2 letters.",
  save: "Could not save that. Try again.",
};

function formatDate(value: string | null | undefined): string {
  if (!value) return "Never";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(
    new Date(value),
  );
}

export default async function AdminProfilePage({ searchParams }: { searchParams?: { done?: string; error?: string } }) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");

  type Member = { created_at: string; last_login_at: string | null };
  const member: Member | null = session.userId
    ? await getServiceClient()
        .from("admin_users")
        .select("created_at, last_login_at")
        .eq("id", session.userId)
        .maybeSingle()
        .then(
          (r) => (r.data as Member | null) ?? null,
          () => null,
        )
    : null;
  const message = searchParams?.done ? MESSAGES[searchParams.done] : undefined;
  const error = searchParams?.error ? ERRORS[searchParams.error] : undefined;

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="profile" title="My profile" />

      {message && (
        <p role="status" className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="card p-5 text-sm leading-relaxed text-slate-300">
          <h2 className="readout-label">Who you are</h2>
          <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-y-2">
            <dt className="text-slate-400">Role</dt>
            <dd className="font-semibold text-white">{ROLE_LABELS[session.role]}</dd>
            <dt className="text-slate-400">Sign-in email</dt>
            <dd className="break-all text-white">{session.email ?? "None: you sign in with the main admin password"}</dd>
            {member && (
              <>
                <dt className="text-slate-400">On the team since</dt>
                <dd className="text-white">{formatDate(member.created_at)}</dd>
                <dt className="text-slate-400">Last sign-in</dt>
                <dd className="text-white">{formatDate(member.last_login_at)} (UK time)</dd>
              </>
            )}
          </dl>
          {session.role === "lord" ? (
            <p className="mt-4 text-slate-400">
              You are the owner. Your account is not stored in the database, so nobody on the team can change or remove
              it.
            </p>
          ) : (
            <form method="post" action="/api/admin/account" className="mt-5 border-t border-dashed border-slate-800 pt-4">
              <input type="hidden" name="action" value="name" />
              <label htmlFor="admin-name" className="label">
                Your name (shown to the team)
              </label>
              <div className="flex flex-wrap gap-2">
                <input id="admin-name" name="name" className="input max-w-xs" defaultValue={session.name} maxLength={80} required />
                <button type="submit" className="btn-secondary !px-4 !py-2">
                  Save name
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">To change your sign-in email, ask the owner.</p>
            </form>
          )}
        </section>

        <section className="card p-5 text-sm leading-relaxed text-slate-300">
          <h2 className="readout-label">What you can do</h2>
          <ul className="mt-3 space-y-1.5">
            {ABILITY_LABELS.map(([permission, label]) => {
              const yes = can(session, permission);
              return (
                <li key={permission} className={yes ? "text-white" : "text-slate-500 line-through decoration-slate-700"}>
                  <span aria-hidden="true">{yes ? "✓ " : "✕ "}</span>
                  {label}
                  <span className="sr-only">{yes ? " (allowed)" : " (not allowed)"}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
