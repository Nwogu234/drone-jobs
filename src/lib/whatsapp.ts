import type { SupabaseClient } from "@supabase/supabase-js";
import { BUTTON, TEMPLATE_DEFINITIONS, TEMPLATE_LANG, TEMPLATES, type Topic } from "@/config/whatsapp-bot";
import { whatsappDigits } from "@/lib/validation";

/**
 * WhatsApp through Meta's WhatsApp Cloud API: job alerts, the welcome
 * message, feature tips and the bot's replies.
 *
 * Needs WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID to send, and
 * WHATSAPP_BUSINESS_ACCOUNT_ID to create the templates from /admin/whatsapp.
 * Every message is logged in whatsapp_messages (supabase/whatsapp-bot-2026-12-07.sql);
 * logging never blocks a send.
 */

const GRAPH_VERSION = "v25.0";
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
/** Meta lets a business reply free for 24 hours after the person's last message. */
export const FREE_WINDOW_MS = 24 * 60 * 60 * 1000;

export function isWhatsAppConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

/** Public number pilots save and message us on, digits only. */
export function businessWhatsAppNumber(): string {
  return whatsappDigits(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "");
}

/** Meta does not deliver marketing templates to US numbers (paused since 1 April 2025). */
export function isUsNumber(phone: string): boolean {
  return whatsappDigits(phone).startsWith("1");
}

/** True while a free reply is allowed (the person wrote to us in the last 24 hours, with a margin). */
export function inFreeWindow(lastInboundAt: string | null | undefined, now = Date.now()): boolean {
  if (!lastInboundAt) return false;
  return now - Date.parse(lastInboundAt) < FREE_WINDOW_MS - 10 * 60 * 1000;
}

export interface SendOutcome {
  ok: boolean;
  error?: string;
}

type Db = SupabaseClient;

export interface LogEntry {
  phone: string;
  pilotId?: string | null;
  direction: "in" | "out";
  kind: string;
  template?: string | null;
  paid?: boolean;
  ok?: boolean;
  body?: string | null;
  error?: string | null;
}

/** Saves a message to the log. Never throws. */
export async function logWhatsApp(supabase: Db | null, entry: LogEntry): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.from("whatsapp_messages").insert({
      phone: whatsappDigits(entry.phone),
      pilot_id: entry.pilotId ?? null,
      direction: entry.direction,
      kind: entry.kind,
      template: entry.template ?? null,
      paid: entry.paid ?? false,
      ok: entry.ok ?? true,
      body: entry.body ? entry.body.slice(0, 4000) : null,
      error: entry.error ? entry.error.slice(0, 500) : null,
    });
    if (error) console.error("[whatsapp] log failed", error.message);
  } catch (error) {
    console.error("[whatsapp] log failed", error);
  }
}

async function post(path: string, payload: unknown): Promise<SendOutcome & { data?: unknown }> {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) return { ok: false, error: "WhatsApp is not configured" };
  try {
    const response = await fetch(`${GRAPH}/${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    const text = await response.text().catch(() => "");
    if (!response.ok) return { ok: false, error: `WhatsApp ${response.status}: ${text.slice(0, 300)}` };
    let data: unknown = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "WhatsApp error" };
  }
}

async function sendMessage(to: string, message: Record<string, unknown>): Promise<SendOutcome> {
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const digits = whatsappDigits(to);
  if (!process.env.WHATSAPP_TOKEN || !phoneId) return { ok: false, error: "WhatsApp is not configured" };
  if (digits.length < 7) return { ok: false, error: "No valid WhatsApp number" };
  const outcome = await post(`${phoneId}/messages`, { messaging_product: "whatsapp", recipient_type: "individual", to: digits, ...message });
  return { ok: outcome.ok, error: outcome.error };
}

/** Template parameters cannot contain new lines, tabs or long runs of spaces. */
function param(value: string, max = 60): { type: "text"; text: string } {
  return { type: "text", text: value.replace(/\s+/g, " ").trim().slice(0, max) || "-" };
}

// ---------------------------------------------------------------------------
// Templates (can be sent any time; cost money outside the free 24 hours)
// ---------------------------------------------------------------------------

export interface JobAlert {
  to: string;
  service: string;
  area: string;
  timing: string;
  credits: number;
  /** The part of the job link after /lead/. */
  leadCode: string;
}

export async function sendWhatsAppJobAlert(alert: JobAlert): Promise<SendOutcome> {
  return sendMessage(alert.to, {
    type: "template",
    template: {
      name: TEMPLATES.jobAlert,
      language: { code: TEMPLATE_LANG },
      components: [
        {
          type: "body",
          parameters: [param(alert.service), param(alert.area), param(alert.timing), param(String(alert.credits))],
        },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: alert.leadCode }] },
      ],
    },
  });
}

/** "Your WhatsApp job alerts are on", with How it works and Stop alerts buttons. */
export async function sendWelcomeTemplate(to: string, firstName: string): Promise<SendOutcome> {
  return sendMessage(to, {
    type: "template",
    template: {
      name: TEMPLATES.welcome,
      language: { code: TEMPLATE_LANG },
      components: [{ type: "body", parameters: [param(firstName || "there", 30)] }],
    },
  });
}

/** Paid marketing tip. Only for people who said yes to tips, and never to US numbers. */
export async function sendTipTemplate(to: string, firstName: string, teaser: string): Promise<SendOutcome> {
  if (isUsNumber(to)) return { ok: false, error: "Marketing templates are not delivered to US numbers" };
  return sendMessage(to, {
    type: "template",
    template: {
      name: TEMPLATES.tip,
      language: { code: TEMPLATE_LANG },
      components: [{ type: "body", parameters: [param(firstName || "there", 30), param(teaser, 400)] }],
    },
  });
}

// ---------------------------------------------------------------------------
// Free replies (only inside the 24 hours after the person last wrote to us)
// ---------------------------------------------------------------------------

export async function sendText(to: string, text: string): Promise<SendOutcome> {
  return sendMessage(to, { type: "text", text: { body: text.slice(0, 4096), preview_url: true } });
}

/** Reply buttons (at most 3, titles at most 20 characters). */
export async function sendButtons(to: string, text: string, buttons: string[]): Promise<SendOutcome> {
  return sendMessage(to, {
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: text.slice(0, 1024) },
      action: {
        buttons: buttons.slice(0, 3).map((title) => ({ type: "reply", reply: { id: title, title: title.slice(0, 20) } })),
      },
    },
  });
}

/** The menu: a list of topics (at most 10 rows). */
export async function sendMenu(to: string, intro: string, topics: Topic[]): Promise<SendOutcome> {
  return sendMessage(to, {
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: intro.slice(0, 1024) },
      footer: { text: "Reply STOP to turn off job alerts" },
      action: {
        button: "Menu",
        sections: [
          {
            title: "Hire a Drone",
            rows: topics.slice(0, 10).map((t) => ({
              id: `topic:${t.id}`,
              title: t.title.slice(0, 24),
              description: t.description.slice(0, 72),
            })),
          },
        ],
      },
    },
  });
}

/** Marks a received message as read (blue ticks). Best effort. */
export async function markRead(messageId: string): Promise<void> {
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!phoneId || !messageId) return;
  await post(`${phoneId}/messages`, { messaging_product: "whatsapp", status: "read", message_id: messageId }).catch(() => null);
}

// ---------------------------------------------------------------------------
// Template management (admin page)
// ---------------------------------------------------------------------------

export interface TemplateStatus {
  name: string;
  status: string;
  category: string;
  rejected_reason?: string;
}

export async function listTemplates(): Promise<{ ok: boolean; templates: TemplateStatus[]; error?: string }> {
  const token = process.env.WHATSAPP_TOKEN;
  const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
  if (!token || !waba) return { ok: false, templates: [], error: "WHATSAPP_TOKEN or WHATSAPP_BUSINESS_ACCOUNT_ID is missing" };
  try {
    const response = await fetch(`${GRAPH}/${waba}/message_templates?fields=name,status,category,rejected_reason&limit=100`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    const body = (await response.json().catch(() => null)) as { data?: TemplateStatus[]; error?: { message?: string } } | null;
    if (!response.ok) return { ok: false, templates: [], error: body?.error?.message ?? `HTTP ${response.status}` };
    return { ok: true, templates: body?.data ?? [] };
  } catch (error) {
    return { ok: false, templates: [], error: error instanceof Error ? error.message : "WhatsApp error" };
  }
}

/** Submits every template the site uses that Meta does not have yet. */
export async function createMissingTemplates(): Promise<{ created: string[]; failed: { name: string; error: string }[] }> {
  const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
  const existing = await listTemplates();
  const have = new Set(existing.templates.map((t) => t.name));
  const created: string[] = [];
  const failed: { name: string; error: string }[] = [];
  if (!waba || !existing.ok) {
    return { created, failed: [{ name: "all", error: existing.error ?? "WHATSAPP_BUSINESS_ACCOUNT_ID is missing" }] };
  }
  for (const definition of TEMPLATE_DEFINITIONS()) {
    if (have.has(definition.name)) continue;
    const outcome = await post(`${waba}/message_templates`, definition);
    if (outcome.ok) created.push(definition.name);
    else failed.push({ name: definition.name, error: outcome.error ?? "failed" });
  }
  return { created, failed };
}

export { BUTTON };
