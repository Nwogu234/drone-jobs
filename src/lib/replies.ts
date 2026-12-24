import { createHmac, timingSafeEqual } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { REPLY_ALERTS_SINCE, REPLY_KEEP_DAYS, REPLY_LOOKBACK_DAYS } from "@/config/job-calls";
import { adminNotificationEmail, sendEmail } from "@/lib/email";
import { type InstantlyReply, receivedEmails } from "@/lib/instantly";

/**
 * Emails the owner as soon as a pilot or client writes back.
 *
 *   Outreach replies   land in Instantly, which only offers webhooks on a dearer
 *                      plan, so /api/cron/replies asks it every 10 minutes
 *   dispatch@          lands in the Resend inbox, which calls /api/webhooks/inbox
 *
 * Each reply is noted in outreach_replies and raises one alert. Built after
 * Drone Force's reply of 9 December 2026 sat unread for two weeks.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface Reply {
  id: string;
  source: "instantly" | "inbox";
  email: string;
  name: string;
  subject: string;
  /** Null when the mailbox does not pass the text on. */
  text: string | null;
  receivedAt: string;
  /** Above 0 interested, below 0 not, null not known. */
  interest: number | null;
  automatic: boolean;
}

const AUTOMATIC_TEXT =
  /please type your reply above this line|your request \(#?\d+\) has been|\b(out of (the )?office|automatic reply|auto-?reply|on annual leave)\b|delivery (has )?failed|undeliverable/i;
const AUTOMATIC_SENDER =
  /^(no-?reply|do-?not-?reply|notifications?|mailer-daemon|postmaster|bounces?|newsletters?|marketing|updates?|feedback)([+._-].*)?@/i;

/** The new part of a reply, without the email it quotes. */
export function newText(text: string): string {
  const cut = text.search(/\n\s*(On .{5,200}wrote:|-{5,}|_{5,}|From: .+@|>)/);
  return (cut > 0 ? text.slice(0, cut) : text).trim().slice(0, 1500);
}

export function fromInstantly(item: InstantlyReply): Reply {
  const sender = item.from_address_json?.[0];
  const email = (sender?.address ?? item.from_address_email ?? item.lead ?? "").toLowerCase();
  const text = item.body?.text ?? item.content_preview ?? "";
  return {
    id: item.id,
    source: "instantly",
    email,
    name: sender?.name?.trim() || email,
    subject: item.subject ?? "",
    text: newText(text),
    receivedAt: item.timestamp_email ?? item.timestamp_created,
    interest: item.i_status ?? null,
    automatic: item.is_auto_reply === 1 || AUTOMATIC_TEXT.test(`${item.subject ?? ""}\n${newText(text)}`) || AUTOMATIC_SENDER.test(email),
  };
}

/** Our own addresses and Muse's hub mailbox, which has its own channel to Claude. */
const OUR_DOMAINS = /@(hireadrone\.co|gethireadrone\.co(\.uk)?|tryhireadrone\.co\.uk|hireadroneuk\.co\.uk)$/i;

export interface InboxEvent {
  type?: string;
  data?: {
    thread?: { folder?: string };
    email?: { id?: string; direction?: string; from?: string; to?: string[]; subject?: string; received_at?: string };
  };
}

/** A person's email to a hireadrone.co address, or null for anything else in the shared Resend account. */
export function fromInbox(event: InboxEvent): Reply | null {
  const mail = event.data?.email;
  if (event.type !== "inbox.email.received" || !mail?.id || mail.direction !== "inbound") return null;
  if (event.data?.thread?.folder === "spam") return null;
  if (!mail.to?.some((to) => /@hireadrone\.co>?\s*$/i.test(to))) return null;
  const parts = /^\s*"?(.*?)"?\s*<([^<>]+)>\s*$/.exec(mail.from ?? "");
  const email = (parts?.[2] ?? mail.from ?? "").trim().toLowerCase();
  if (!email || OUR_DOMAINS.test(email)) return null;
  return {
    id: mail.id,
    source: "inbox",
    email,
    name: parts?.[1] || email,
    subject: mail.subject ?? "",
    text: null,
    receivedAt: mail.received_at ?? new Date().toISOString(),
    interest: null,
    automatic: AUTOMATIC_SENDER.test(email) || AUTOMATIC_TEXT.test(mail.subject ?? ""),
  };
}

/** Resend signs webhooks the Svix way: HMAC of "id.timestamp.body". */
export function validInboxSignature(body: string, headers: Headers, now = Date.now()): boolean {
  const secret = process.env.RESEND_INBOX_WEBHOOK_SECRET;
  const id = headers.get("svix-id");
  const at = headers.get("svix-timestamp");
  if (!secret || !id || !at || Math.abs(now / 1000 - Number(at)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${at}.${body}`).digest();
  return (headers.get("svix-signature") ?? "").split(" ").some((part) => {
    const given = Buffer.from(part.replace(/^v1,/, ""), "base64");
    return part.startsWith("v1,") && given.length === expected.length && timingSafeEqual(given, expected);
  });
}

async function whoIs(supabase: SupabaseClient, email: string): Promise<string | null> {
  const match = email.replace(/[\\%_]/g, "\\$&");
  const [pilot, client, prospect] = await Promise.all([
    supabase.from("pilots").select("business_name").ilike("email", match).limit(1),
    supabase.from("job_briefs").select("id").ilike("client_email", match).limit(1),
    supabase.from("prospects").select("business_name").ilike("business_email", match).limit(1),
  ]);
  if (pilot.data?.length) return `Signed-up pilot: ${pilot.data[0].business_name}`;
  if (client.data?.length) return "Client who posted a job";
  if (prospect.data?.length) return `Pilot business we emailed: ${prospect.data[0].business_name}`;
  return null;
}

/** Notes a reply and emails the owner about it, once. Returns true when an alert went out. */
export async function handleReply(supabase: SupabaseClient, reply: Reply): Promise<boolean> {
  const { data: known, error: readError } = await supabase.from("outreach_replies").select("alerted_at").eq("id", reply.id).maybeSingle();
  if (readError) throw new Error(readError.message);
  if (known?.alerted_at) return false;
  if (!known) {
    const { error } = await supabase.from("outreach_replies").insert({
      id: reply.id,
      source: reply.source,
      from_email: reply.email,
      received_at: reply.receivedAt,
      interest: reply.interest === null ? null : Math.sign(reply.interest),
      automatic: reply.automatic,
    });
    if (error) throw new Error(error.message);
  }
  if (reply.automatic || Date.parse(reply.receivedAt) < Date.parse(REPLY_ALERTS_SINCE)) return false;

  const role = await whoIs(supabase, reply.email);
  const interest = reply.interest ?? 0;
  const subject =
    interest > 0 ? `Interested: ${reply.name} replied` : interest < 0 ? `Not interested: ${reply.name} replied` : `${reply.name} replied`;
  const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(reply.receivedAt));
  const alert = adminNotificationEmail(subject, [
    [role ?? "Not in our records yet", `${reply.name} (${reply.email})`, `${when}, UK time`, `Subject: ${reply.subject}`].join("\n"),
    ...(reply.text ? [`They wrote:\n${reply.text}`] : []),
    reply.source === "instantly"
      ? "Read and answer it: https://app.instantly.ai/app/unibox"
      : "Read and answer it: https://resend.com/inboxes",
    "Or tell Claude in the Drone Jobs project what you want to say. Answering this alert does not reach them.",
  ]);
  if (!alert) throw new Error("ADMIN_NOTIFY_EMAIL is not set");
  const outcome = await sendEmail(alert);
  // Not marked as alerted, so the next check tries again.
  if (!outcome.ok) throw new Error(outcome.error ?? "The alert email failed");
  const { error } = await supabase.from("outreach_replies").update({ alerted_at: new Date().toISOString() }).eq("id", reply.id);
  if (error) throw new Error(error.message);
  return true;
}

const WATCH_KEY = "reply_watch";

export interface ReplyWatch {
  checkedAt: string | null;
  failingSince: string | null;
  error: string | null;
  warnedAt: string | null;
}

export async function getReplyWatch(supabase: SupabaseClient): Promise<ReplyWatch> {
  const { data } = await supabase.from("outreach_state").select("value").eq("key", WATCH_KEY).maybeSingle();
  const empty = { checkedAt: null, failingSince: null, error: null, warnedAt: null };
  return { ...empty, ...(JSON.parse((data?.value as string | undefined) ?? "{}") as Partial<ReplyWatch>) };
}

/** Checks Instantly for new replies. If it cannot for an hour, the owner is told that too, once a day. */
export async function checkInstantlyReplies(supabase: SupabaseClient, now = Date.now()): Promise<{ alerts: number; error: string | null }> {
  // Before job-calls-2026-12-24.sql has been run there is nowhere to note a reply: say so in the
  // server log, but send no "not working" email about a check that has not been set up yet.
  const ready = await supabase.from("outreach_replies").select("id").limit(1);
  if (ready.error?.code === "PGRST205" || ready.error?.code === "42P01") {
    return { alerts: 0, error: "Not set up yet: run supabase/job-calls-2026-12-24.sql" };
  }
  const watch = await getReplyWatch(supabase);
  let alerts = 0;
  const errors: string[] = [];
  try {
    for (const item of await receivedEmails(new Date(now - REPLY_LOOKBACK_DAYS * DAY))) {
      try {
        if (await handleReply(supabase, fromInstantly(item))) alerts += 1;
      } catch (error) {
        errors.push(error instanceof Error ? error.message : "failed");
      }
    }
    await supabase.from("outreach_replies").delete().lt("received_at", new Date(now - REPLY_KEEP_DAYS * DAY).toISOString());
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "failed");
  }

  const at = new Date(now).toISOString();
  const error = errors[0] ?? null;
  const next: ReplyWatch = error
    ? { ...watch, failingSince: watch.failingSince ?? at, error }
    : { checkedAt: at, failingSince: null, error: null, warnedAt: watch.warnedAt };
  const failingFor = next.failingSince ? now - Date.parse(next.failingSince) : 0;
  if (error && failingFor >= HOUR && (!watch.warnedAt || now - Date.parse(watch.warnedAt) >= DAY)) {
    const warning = adminNotificationEmail("Reply alerts are not working", [
      "The site cannot check Instantly for replies from pilots, so you may miss one until this is fixed.",
      `Reason: ${error}`,
      "Look for replies yourself: https://app.instantly.ai/app/unibox",
    ]);
    if (warning && (await sendEmail(warning)).ok) next.warnedAt = at;
  }
  const saved = await supabase.from("outreach_state").upsert({ key: WATCH_KEY, value: JSON.stringify(next) }, { onConflict: "key" });
  if (saved.error) console.error("[replies] could not save the check", saved.error.message);
  return { alerts, error };
}
