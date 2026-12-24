import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { can, getAdminSession, homePathFor } from "@/lib/admin-auth";
import {
  DOMAIN_CHECK_HOURS,
  type DomainStatus,
  type SendingDomain,
  checkDomain,
  suggestedStatus,
  testLinks,
} from "@/lib/domain-health";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sending domains",
  robots: { index: false, follow: false },
};

const STATUS: Record<DomainStatus, { label: string; className: string }> = {
  active: { label: "Healthy", className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" },
  watch: { label: "Check this", className: "border-amber-500/40 bg-amber-500/10 text-amber-200" },
  listed: { label: "Blacklisted", className: "border-red-500/40 bg-red-500/10 text-red-200" },
  retired: { label: "Retired", className: "border-slate-700 bg-slate-800 text-slate-400" },
};

const ORDER: Record<DomainStatus, number> = { listed: 0, watch: 1, active: 2, retired: 3 };

const MESSAGES: Record<string, string> = {
  added: "Domain added. It is checked straight away and then twice a day.",
  checked: "Checked.",
  listed: "Marked as blacklisted. Now follow the retire steps on it.",
  cleared: "Marked as healthy.",
  retired: "Retired. Tell your manager so they can decide whether a new domain is needed.",
  deleted: "Removed.",
};

const ERRORS: Record<string, string> = {
  domain: "That does not look like a domain. Type it like example.com.",
  exists: "That domain is already on the list.",
  save: "Could not save. Check the table is set up in Supabase (supabase/sending-domains.sql).",
  missing: "That domain is no longer on the list.",
  role: "Only managers can add or remove domains.",
  evidence: "Paste the link or name of the test that shows it is blacklisted.",
  "not-listed": "Only a domain marked as blacklisted can be retired.",
  "retire-steps": "Tick both steps and write what you think caused it before retiring.",
  form: "Something went wrong with that form. Try again.",
};

function formatDate(value: string | null): string {
  if (!value) return "Never";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(
    new Date(value),
  );
}

/** Check domains whose last check is old, a few per page load, so the list stays fresh without a cron job. */
async function refreshStale(domains: SendingDomain[]): Promise<SendingDomain[]> {
  const cutoff = Date.now() - DOMAIN_CHECK_HOURS * 3_600_000;
  const stale = domains
    .filter((d) => d.status !== "retired" && (!d.last_checked_at || new Date(d.last_checked_at).getTime() < cutoff))
    .slice(0, 4);
  if (stale.length === 0) return domains;
  const supabase = getServiceClient();
  const updated = new Map<string, Partial<SendingDomain>>();
  await Promise.all(
    stale.map(async (d) => {
      const check = await checkDomain(d.domain);
      const update: Partial<SendingDomain> = { last_check: check, last_checked_at: check.checkedAt };
      if (d.status === "active" || d.status === "watch") update.status = suggestedStatus(check);
      const { error } = await supabase.from("sending_domains").update(update).eq("id", d.id);
      if (!error) updated.set(d.id, update);
    }),
  );
  return domains.map((d) => ({ ...d, ...(updated.get(d.id) ?? {}) }));
}

function CheckSummary({ domain }: { domain: SendingDomain }) {
  const check = domain.last_check;
  if (!check) return <p className="text-sm text-slate-400">Not checked yet.</p>;
  const records = [
    { label: "MX (receives mail)", ok: check.mx },
    { label: "SPF", ok: check.spf },
    { label: "DMARC", ok: check.dmarc },
  ];
  return (
    <div className="space-y-1 text-sm">
      <p className={check.listedOn.length ? "text-red-300" : "text-emerald-300"}>
        {check.listedOn.length
          ? `Blacklists that list it: ${check.listedOn.join(", ")}`
          : "Not found on the blacklists we can ask automatically."}
      </p>
      {check.couldNotCheck.length > 0 && (
        <p className="text-xs text-slate-500">Could not ask: {check.couldNotCheck.join(", ")}. Use the test links.</p>
      )}
      <p className="text-slate-400">
        {records.map((r, i) => (
          <span key={r.label} className={r.ok ? "text-slate-300" : "text-amber-300"}>
            {i > 0 ? " · " : ""}
            {r.ok ? "✓" : "✗"} {r.label}
          </span>
        ))}
      </p>
      <p className="text-xs text-slate-500">Checked {formatDate(domain.last_checked_at)} UTC</p>
    </div>
  );
}

export default async function DomainsPage({ searchParams }: { searchParams?: { done?: string; error?: string } }) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  if (!can(session, "domains")) redirect(homePathFor(session.role));
  const manager = can(session, "manageDomains");

  let domains: SendingDomain[] = [];
  let loadError: string | null = null;
  try {
    const { data, error } = await getServiceClient()
      .from("sending_domains")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) loadError = error.message;
    domains = await refreshStale((data ?? []) as SendingDomain[]);
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load the domains.";
  }
  domains = domains.map((d) => (d.status in STATUS ? d : { ...d, status: "watch" as const }));
  domains.sort((a, b) => ORDER[a.status] - ORDER[b.status]);

  const message = searchParams?.done ? MESSAGES[searchParams.done] : undefined;
  const error = searchParams?.error ? ERRORS[searchParams.error] : undefined;
  const needsAttention = domains.filter((d) => d.status === "watch" || d.status === "listed").length;

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="domains" title="Sending domains" />
      <p className="mt-3 max-w-3xl text-sm text-slate-400">
        The domains and mailboxes we send cold email from. Each one is checked against public blacklists twice a day.
        When one says <strong className="text-amber-200">Check this</strong>, test it with the links, then either mark
        it healthy or blacklisted. A blacklisted domain is retired: paused in Instantly and cancelled at the email
        provider. See <a href="/admin/handbook" className="text-brand-300 underline underline-offset-2">the Handbook</a>{" "}
        for the steps.
      </p>

      {message && (
        <p role="status" className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          {message}
        </p>
      )}
      {(error || loadError) && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error ?? `Could not load the domains: ${loadError}. Run supabase/sending-domains.sql in Supabase.`}
        </p>
      )}

      <p className="mt-6 text-sm text-slate-300">
        {domains.length === 0
          ? "No sending domains yet."
          : needsAttention > 0
            ? `${needsAttention} domain${needsAttention === 1 ? " needs" : "s need"} attention.`
            : "All sending domains look healthy."}
      </p>

      <div className="mt-5 space-y-5">
        {domains.map((d) => (
          <article key={d.id} id={`domain-${d.id}`} className="card scroll-mt-6 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-white">{d.domain}</h2>
                <p className="text-sm text-slate-400">
                  {d.provider}
                  {d.mailboxes ? ` · ${d.mailboxes}` : ""}
                </p>
              </div>
              <span className={`badge ${STATUS[d.status].className}`}>{STATUS[d.status].label}</span>
            </div>

            <div className="mt-4">
              <CheckSummary domain={d} />
            </div>

            {d.status !== "retired" && (
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  {testLinks(d.domain).map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary !px-3 !py-2 text-sm"
                    >
                      {link.label}
                    </a>
                  ))}
                  <form method="post" action="/api/admin/domains">
                    <input type="hidden" name="action" value="check" />
                    <input type="hidden" name="id" value={d.id} />
                    <button type="submit" className="btn-secondary !px-3 !py-2 text-sm">
                      Check again now
                    </button>
                  </form>
                </div>

                {d.status !== "listed" ? (
                  <div className="mt-4 grid gap-3 border-t border-slate-800 pt-4 sm:grid-cols-[1fr_auto]">
                    <form method="post" action="/api/admin/domains" className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="action" value="confirm_listed" />
                      <input type="hidden" name="id" value={d.id} />
                      <div className="min-w-[14rem] flex-1">
                        <label htmlFor={`evidence-${d.id}`} className="label">
                          The test shows it is blacklisted? Paste the result link
                        </label>
                        <input id={`evidence-${d.id}`} name="evidence" className="input text-sm" maxLength={500} />
                      </div>
                      <button type="submit" className="btn-secondary !px-3 !py-2 !text-red-300">
                        Mark as blacklisted
                      </button>
                    </form>
                    {d.status === "watch" && (
                      <form method="post" action="/api/admin/domains" className="self-end">
                        <input type="hidden" name="action" value="clear" />
                        <input type="hidden" name="id" value={d.id} />
                        <button type="submit" className="btn-secondary !px-3 !py-2">
                          Tested: it is fine
                        </button>
                      </form>
                    )}
                  </div>
                ) : (
                  <form method="post" action="/api/admin/domains" className="mt-4 space-y-3 border-t border-slate-800 pt-4">
                    <input type="hidden" name="action" value="retire" />
                    <input type="hidden" name="id" value={d.id} />
                    <p className="text-sm font-semibold text-white">Retire this domain</p>
                    {d.listed_evidence && <p className="text-xs text-slate-500">Evidence: {d.listed_evidence}</p>}
                    <label className="flex items-start gap-2 text-sm text-slate-300">
                      <input type="checkbox" name="paused_in_instantly" className="mt-1" />
                      1. I paused every mailbox on this domain in Instantly (Email accounts, then Pause).
                    </label>
                    <label className="flex items-start gap-2 text-sm text-slate-300">
                      <input type="checkbox" name="cancelled_at_provider" className="mt-1" />
                      2. I cancelled this domain and its mailboxes at {d.provider} (contract cancelled, not renewing).
                    </label>
                    <div>
                      <label htmlFor={`reason-${d.id}`} className="label">
                        3. What do you think caused it? (for example: too many sends a day, a bad list, many spam reports)
                      </label>
                      <input id={`reason-${d.id}`} name="retire_reason" className="input text-sm" maxLength={500} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" className="btn-primary !px-4 !py-2">
                        Mark as retired
                      </button>
                    </div>
                  </form>
                )}
                {d.status === "listed" && manager && (
                  <form method="post" action="/api/admin/domains" className="mt-2">
                    <input type="hidden" name="action" value="clear" />
                    <input type="hidden" name="id" value={d.id} />
                    <button type="submit" className="text-xs text-slate-500 underline underline-offset-2">
                      Marked by mistake? Mark it healthy again
                    </button>
                  </form>
                )}
              </>
            )}

            {d.status === "retired" && (
              <p className="mt-4 text-sm text-slate-400">
                Retired {formatDate(d.retired_at)} UTC{d.handled_by ? ` by ${d.handled_by}` : ""}. Cause: {d.retire_reason}
              </p>
            )}

            {manager && (d.status === "retired" || !d.last_checked_at) && (
              <form method="post" action="/api/admin/domains" className="mt-3">
                <input type="hidden" name="action" value="delete" />
                <input type="hidden" name="id" value={d.id} />
                <button type="submit" className="text-xs text-slate-500 underline underline-offset-2">
                  Remove from the list
                </button>
              </form>
            )}
          </article>
        ))}
      </div>

      {manager && (
        <form method="post" action="/api/admin/domains" className="card mt-10 grid gap-3 p-5 sm:grid-cols-[1fr_10rem_1fr_auto] sm:items-end">
          <input type="hidden" name="action" value="add" />
          <div>
            <label htmlFor="new-domain" className="label">
              Add a sending domain
            </label>
            <input id="new-domain" name="domain" className="input" placeholder="gethireadrone.co" required />
          </div>
          <div>
            <label htmlFor="new-provider" className="label">
              Email provider
            </label>
            <select id="new-provider" name="provider" className="input" defaultValue="IONOS">
              <option>IONOS</option>
              <option>Google Workspace</option>
              <option>Microsoft 365</option>
              <option>Other</option>
            </select>
          </div>
          <div>
            <label htmlFor="new-mailboxes" className="label">
              Mailboxes on it
            </label>
            <input id="new-mailboxes" name="mailboxes" className="input" placeholder="clemence@, clem@" />
          </div>
          <button type="submit" className="btn-primary !px-4 !py-2">
            Add
          </button>
        </form>
      )}
    </div>
  );
}
