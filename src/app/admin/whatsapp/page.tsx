import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { paidTipsPerMonth, TEMPLATES } from "@/config/whatsapp-bot";
import { getAdminSession, can } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";
import { businessWhatsAppNumber, inFreeWindow, isWhatsAppConfigured, listTemplates } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "WhatsApp bot", robots: { index: false, follow: false } };

interface LogRow {
  id: string;
  created_at: string;
  phone: string;
  direction: "in" | "out";
  kind: string;
  template: string | null;
  paid: boolean;
  ok: boolean;
  body: string | null;
  error: string | null;
}

/** Rough cost of one paid message in pounds (Meta's July 2026 GBP rate card; UK rates, the highest of our main markets). */
const ROUGH_GBP: Record<string, number> = { tip: 0.0458, welcome: 0.0159, job_alert: 0.0159 };

function when(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(value));
}

const ERRORS: Record<string, string> = {
  role: "Only the owner can create templates.",
  reply: "Type a message first.",
  window: "That person last wrote more than 24 hours ago. Meta only allows free-form replies within 24 hours of their last message.",
  send: "WhatsApp did not accept the message. See the log below.",
  form: "Something went wrong. Try again.",
};

export default async function WhatsAppAdminPage({
  searchParams,
}: {
  searchParams: { created?: string; failed?: string; error?: string; done?: string };
}) {
  const session = await getAdminSession();
  if (!session || !can(session, "dispatch")) redirect("/admin");

  const supabase = getServiceClient();
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [templates, logResult, monthResult, contactsResult] = await Promise.all([
    listTemplates(),
    supabase.from("whatsapp_messages").select("*").order("created_at", { ascending: false }).limit(60),
    supabase.from("whatsapp_messages").select("kind, paid").eq("paid", true).gte("created_at", monthStart.toISOString()),
    supabase.from("whatsapp_contacts").select("phone, tips_opt_in, last_inbound_at"),
  ]);
  const tablesMissing = Boolean(logResult.error);
  const log = (logResult.data ?? []) as LogRow[];
  const paidThisMonth = (monthResult.data ?? []) as { kind: string }[];
  const contacts = (contactsResult.data ?? []) as { phone: string; tips_opt_in: boolean; last_inbound_at: string | null }[];
  const paidByKind = paidThisMonth.reduce<Record<string, number>>((acc, row) => {
    acc[row.kind] = (acc[row.kind] ?? 0) + 1;
    return acc;
  }, {});
  const roughCost = Object.entries(paidByKind).reduce((sum, [kind, n]) => sum + n * (ROUGH_GBP[kind] ?? 0.0458), 0);
  const openWindows = new Set(contacts.filter((c) => inFreeWindow(c.last_inbound_at)).map((c) => c.phone));
  const templateStatus = new Map(templates.templates.map((t) => [t.name, t]));

  const setup = [
    { label: "WhatsApp keys in Vercel (WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID)", ok: isWhatsAppConfigured() },
    { label: "Business account id (WHATSAPP_BUSINESS_ACCOUNT_ID)", ok: Boolean(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID) },
    { label: "Webhook secrets (WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET)", ok: Boolean(process.env.WHATSAPP_VERIFY_TOKEN && process.env.WHATSAPP_APP_SECRET) },
    { label: "Public number on the site (NEXT_PUBLIC_WHATSAPP_NUMBER)", ok: Boolean(businessWhatsAppNumber()) },
    { label: "Database tables (supabase/whatsapp-bot-2026-12-07.sql)", ok: !tablesMissing },
    { label: "AI answers (ANTHROPIC_API_KEY)", ok: Boolean(process.env.ANTHROPIC_API_KEY) },
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <AdminNav session={session} current="whatsapp" title="WhatsApp bot" />

      {searchParams.error && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">
          {ERRORS[searchParams.error] ?? ERRORS.form}
        </p>
      )}
      {searchParams.done === "reply" && (
        <p className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-200">Sent.</p>
      )}
      {searchParams.created && (
        <p className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-200">
          Templates sent to Meta for approval: {searchParams.created === "none" ? "none needed" : searchParams.created}.
          {searchParams.failed ? ` Problems: ${searchParams.failed}` : ""} Meta usually approves within minutes to a day.
        </p>
      )}

      <section className="mt-8 grid gap-4 md:grid-cols-3">
        <div className="card p-5">
          <p className="readout-label">Setup</p>
          <ul className="mt-3 space-y-2 text-sm">
            {setup.map((item) => (
              <li key={item.label} className={item.ok ? "text-emerald-300" : "text-amber-300"}>
                {item.ok ? "✓" : "○"} {item.label}
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-5">
          <p className="readout-label">This month (paid messages)</p>
          <p className="mt-3 text-3xl font-bold text-white">about £{roughCost.toFixed(2)}</p>
          <p className="mt-2 text-sm text-slate-300">
            Job alerts {paidByKind.job_alert ?? 0} · Welcome {paidByKind.welcome ?? 0} · Tips {paidByKind.tip ?? 0} of{" "}
            {paidTipsPerMonth()} allowed
          </p>
          <p className="mt-2 text-xs text-slate-400">
            Rough, at UK rates. Replies within 24 hours of a person&apos;s message are free. Meta bills the card on your
            WhatsApp account; the exact bill is in Meta Business Suite, Billing.
          </p>
        </div>
        <div className="card p-5">
          <p className="readout-label">People</p>
          <p className="mt-3 text-sm text-slate-300">
            {contacts.length} numbers have talked to the bot · {contacts.filter((c) => c.tips_opt_in).length} said yes to
            tips · {openWindows.size} can be answered free right now
          </p>
        </div>
      </section>

      <section className="mt-8 card p-5">
        <p className="readout-label">Message templates on Meta</p>
        {!templates.ok && <p className="mt-2 text-sm text-amber-300">Cannot read templates yet: {templates.error}</p>}
        <ul className="mt-3 space-y-1 text-sm text-slate-300">
          {Object.values(TEMPLATES).map((name) => {
            const t = templateStatus.get(name);
            return (
              <li key={name}>
                <code>{name}</code>: {t ? `${t.status}${t.rejected_reason && t.rejected_reason !== "NONE" ? ` (${t.rejected_reason})` : ""}, ${t.category}` : "not created yet"}
              </li>
            );
          })}
        </ul>
        {session.role === "lord" && (
          <form method="post" action="/api/admin/whatsapp" className="mt-4">
            <input type="hidden" name="action" value="templates" />
            <button type="submit" className="btn !px-4 !py-2">
              Create missing templates on Meta
            </button>
          </form>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-white">Latest messages</h2>
        {tablesMissing && (
          <p className="mt-2 text-sm text-amber-300">Run supabase/whatsapp-bot-2026-12-07.sql in the Supabase SQL Editor first.</p>
        )}
        <div className="mt-4 space-y-2">
          {log.map((row) => (
            <div key={row.id} className={`card p-3 text-sm ${row.direction === "in" ? "border-l-4 border-l-cyan-500" : ""}`}>
              <p className="text-xs text-slate-400">
                {when(row.created_at)} · +{row.phone} · {row.direction === "in" ? "they wrote" : `we sent (${row.kind})`}
                {row.paid ? " · paid" : ""}
                {!row.ok ? ` · FAILED: ${row.error ?? ""}` : ""}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-slate-200">{row.body ?? ""}</p>
              {row.direction === "in" && openWindows.has(row.phone) && (
                <form method="post" action="/api/admin/whatsapp" className="mt-2 flex gap-2">
                  <input type="hidden" name="action" value="reply" />
                  <input type="hidden" name="phone" value={row.phone} />
                  <input name="text" className="input !py-1" placeholder="Reply as a person (free, within 24 hours)" maxLength={2000} />
                  <button type="submit" className="btn-secondary !px-3 !py-1">
                    Send
                  </button>
                </form>
              )}
            </div>
          ))}
          {log.length === 0 && !tablesMissing && <p className="text-sm text-slate-400">No messages yet.</p>}
        </div>
      </section>
    </main>
  );
}
