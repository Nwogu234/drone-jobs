import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import type { AccountRequest } from "@/lib/account-settings";
import { can, getAdminSession } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin settings",
  robots: { index: false, follow: false },
};

const MESSAGES: Record<string, string> = {
  password: "Password changed. Any other device signed in as you has been signed out.",
  closed: "Account closed and their data deleted. We emailed them to confirm.",
  declined: "Request turned down. Their account stays as it is. Tell them why by email.",
};
const ERRORS: Record<string, string> = {
  current: "Your current password was not right.",
  short: "The new password must be at least 12 characters.",
  match: "The two new passwords were different.",
  same: "The new password is the same as the old one.",
  locked: "Too many tries. Wait 15 minutes.",
  lord: "Your password is the ADMIN_PASSWORD setting in Vercel. See the steps below.",
  save: "Could not save that. Try again.",
  form: "Something went wrong with that form. Try again.",
  missing: "That request is no longer there.",
  handled: "Someone already dealt with that request.",
  close: "Could not close that account. Nothing was emailed. Try again, or tell Claude in the project.",
};

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(
    new Date(value),
  );
}

function daysLeft(created: string): number {
  return Math.max(0, 30 - Math.floor((Date.now() - Date.parse(created)) / 86_400_000));
}

export default async function AdminSettingsPage({ searchParams }: { searchParams?: { done?: string; error?: string } }) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  const isOwner = can(session, "settings");
  const seesClosures = can(session, "dispatch");

  let requests: AccountRequest[] = [];
  let requestsReady = true;
  if (seesClosures) {
    const { data, error } = await getServiceClient()
      .from("account_requests")
      .select("*")
      .eq("status", "open")
      .order("created_at", { ascending: true })
      .limit(100)
      .then((r) => r, () => ({ data: null, error: { message: "unavailable" } }));
    if (error) requestsReady = false;
    requests = (data ?? []) as AccountRequest[];
  }

  const message = searchParams?.done ? MESSAGES[searchParams.done] : undefined;
  const error = searchParams?.error ? ERRORS[searchParams.error] : undefined;

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="settings" title="Settings" />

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
          <h2 className="readout-label">Password</h2>
          {session.role === "lord" ? (
            <div className="mt-2 space-y-2">
              <p>
                Your password is kept in Vercel, not here, so nobody who gets into the database can change it. To change
                it:
              </p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>
                  Open{" "}
                  <a className="prose-link" href="https://vercel.com/dashboard" target="_blank" rel="noreferrer">
                    Vercel
                  </a>{" "}
                  &gt; project drone-jobs &gt; Settings &gt; Environment Variables.
                </li>
                <li>Edit ADMIN_PASSWORD, type the new password and save.</li>
                <li>Go to Deployments, open the top one, press the three dots and choose Redeploy.</li>
              </ol>
              <p className="text-slate-400">
                Changing it signs out everyone on the team as well, which is also how you sign out every device.
              </p>
            </div>
          ) : (
            <form method="post" action="/api/admin/account" className="mt-3 space-y-3">
              <input type="hidden" name="action" value="password" />
              <div>
                <label htmlFor="pw-current" className="label">
                  Current password
                </label>
                <input id="pw-current" name="current" type="password" className="input" autoComplete="current-password" required />
              </div>
              <div>
                <label htmlFor="pw-new" className="label">
                  New password (12 characters or more)
                </label>
                <input id="pw-new" name="new" type="password" className="input" autoComplete="new-password" minLength={12} required />
              </div>
              <div>
                <label htmlFor="pw-again" className="label">
                  New password again
                </label>
                <input id="pw-again" name="again" type="password" className="input" autoComplete="new-password" minLength={12} required />
              </div>
              <button type="submit" className="btn-primary">
                Change password
              </button>
            </form>
          )}
        </section>

        {session.role !== "lord" && (
          <section className="card p-5 text-sm leading-relaxed text-slate-300">
            <h2 className="readout-label">Signed-in devices</h2>
            <p className="mt-2">
              Lost a phone, or signed in on a shared computer? Sign out everywhere. You will need your password to sign
              back in.
            </p>
            <form method="post" action="/api/admin/account" className="mt-3">
              <input type="hidden" name="action" value="signout-all" />
              <button type="submit" className="btn-secondary !px-4 !py-2">
                Sign out on every device
              </button>
            </form>
          </section>
        )}
      </div>

      {seesClosures && (
        <section id="closures" className="mt-10 scroll-mt-24">
          <h2 className="section-title">Account closure requests</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            Pilots and clients who asked us to close their account and delete their data. UK law gives you one month to
            act. Approving closes the account straight away and cannot be undone: for a pilot, the listing comes down,
            photos and contact details are deleted and any Pro subscription is stopped in Stripe; for a client, their
            account goes and their details are removed from their requests. Payment records stay (6-year tax rule).
            {isOwner ? "" : " Only the owner can approve."}
          </p>
          {!requestsReady ? (
            <p className="card mt-5 p-6 text-sm text-slate-400">
              This list switches on once the account settings SQL has been run in Supabase.
            </p>
          ) : requests.length === 0 ? (
            <p className="card mt-5 p-6 text-sm text-slate-400">No open requests.</p>
          ) : (
            <ul className="mt-5 space-y-3">
              {requests.map((r) => (
                <li key={r.id} className="card flex flex-wrap items-start justify-between gap-4 p-5 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-white">
                      {r.name || "(no name)"} · <span className="capitalize">{r.account_type}</span>
                    </p>
                    <p className="break-all text-slate-400">{r.email}</p>
                    <p className="mt-1 text-slate-400">
                      Asked {formatDate(r.created_at)} UK ·{" "}
                      <span className={daysLeft(r.created_at) <= 7 ? "text-amber-300" : ""}>
                        {daysLeft(r.created_at)} days left
                      </span>
                    </p>
                    {r.reason && <p className="mt-2 text-slate-300">&ldquo;{r.reason}&rdquo;</p>}
                  </div>
                  {isOwner && (
                    <div className="flex flex-wrap gap-2">
                      <form method="post" action="/api/admin/account-requests">
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="action" value="approve" />
                        <button type="submit" className="btn-secondary !border-red-400/60 !px-4 !py-2 !text-red-200">
                          Approve and close
                        </button>
                      </form>
                      <form method="post" action="/api/admin/account-requests">
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="action" value="decline" />
                        <button type="submit" className="btn-secondary !px-4 !py-2">
                          Turn down
                        </button>
                      </form>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
