import { whatsappDigits } from "@/lib/validation";

/**
 * WhatsApp job alerts through Meta's WhatsApp Cloud API.
 *
 * Needs WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID. Alerts use an approved
 * message template (WHATSAPP_TEMPLATE, default "new_job_alert", language
 * WHATSAPP_TEMPLATE_LANG, default "en_GB") with this body:
 *   New {{1}} job in {{2}}, needed {{3}}. Quote for {{4}} credits before other pilots do.
 * and a "Visit website" button whose URL ends in {{1}}, set to
 * https://<site>/lead/{{1}}.
 */

const GRAPH_VERSION = "v21.0";

export function isWhatsAppConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

/** Public number pilots save and message us on, digits only. */
export function businessWhatsAppNumber(): string {
  return whatsappDigits(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "");
}

export interface JobAlert {
  to: string;
  service: string;
  area: string;
  timing: string;
  credits: number;
  /** The part of the job link after /lead/. */
  leadCode: string;
}

export async function sendWhatsAppJobAlert(alert: JobAlert): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const to = whatsappDigits(alert.to);
  if (!token || !phoneId) return { ok: false, error: "WhatsApp is not configured" };
  if (to.length < 7) return { ok: false, error: "No valid WhatsApp number" };
  // Template parameters cannot contain new lines or long runs of spaces.
  const text = (value: string) => value.replace(/\s+/g, " ").trim().slice(0, 60) || "-";
  try {
    const response = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: process.env.WHATSAPP_TEMPLATE || "new_job_alert",
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "en_GB" },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: text(alert.service) },
                { type: "text", text: text(alert.area) },
                { type: "text", text: text(alert.timing) },
                { type: "text", text: String(alert.credits) },
              ],
            },
            {
              type: "button",
              sub_type: "url",
              index: "0",
              parameters: [{ type: "text", text: alert.leadCode }],
            },
          ],
        },
      }),
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return { ok: false, error: `WhatsApp ${response.status}: ${detail.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "WhatsApp error" };
  }
}
