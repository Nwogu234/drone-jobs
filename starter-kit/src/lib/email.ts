import { SITE, absoluteUrl } from "@/config/kit";
import { signLink } from "@/lib/signed-link";
import { escapeHtml } from "@/lib/validation";

/**
 * Email through Resend's API (no SDK). If Resend is down, the email waits in
 * the email_outbox table and the daily job (/api/cron/outbox) sends it again,
 * so nothing is lost.
 *
 * Env: RESEND_API_KEY, RESEND_FROM_EMAIL (for example "My Project <hello@mydomain.com>").
 * RESEND_API_URL only points tests at a fake mail server; never set it in production.
 */
const RESEND_ENDPOINT = process.env.RESEND_API_URL || "https://api.resend.com/emails";
const DEFAULT_FROM = `${SITE.name} <onboarding@resend.dev>`;

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  headers?: Record<string, string>;
}

export interface EmailOutcome {
  to: string;
  ok: boolean;
  error?: string;
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export async function sendEmail(message: EmailMessage): Promise<EmailOutcome> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { to: message.to, ok: false, error: "RESEND_API_KEY is not set" };
  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || DEFAULT_FROM,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        ...(message.headers ? { headers: message.headers } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return { to: message.to, ok: false, error: `Resend ${response.status}: ${detail.slice(0, 200)}` };
    }
    return { to: message.to, ok: true };
  } catch (error) {
    return { to: message.to, ok: false, error: error instanceof Error ? error.message : "Unknown email error" };
  }
}

/** Sends now; anything that fails is queued for the daily retry. */
export async function sendEmails(messages: EmailMessage[]): Promise<EmailOutcome[]> {
  const outcomes = await Promise.all(messages.map((m) => sendEmail(m)));
  const failed: EmailMessage[] = [];
  outcomes.forEach((outcome, i) => {
    if (outcome.ok) return;
    console.error(`[email] failed for ${outcome.to}: ${outcome.error}`);
    if (isEmailConfigured()) failed.push(messages[i]);
  });
  if (failed.length > 0) await queueForRetry(failed, outcomes.find((o) => !o.ok)?.error ?? "");
  return outcomes;
}

async function queueForRetry(messages: EmailMessage[], error: string): Promise<void> {
  try {
    const { sql } = await import("@/lib/db");
    const db = sql();
    await db.transaction(
      messages.map(
        (m) => db`insert into email_outbox (to_email, subject, html, text, reply_to, attempts, last_error)
                  values (${m.to}, ${m.subject}, ${m.html}, ${m.text}, ${m.replyTo ?? null}, 1, ${error.slice(0, 500)})`,
      ),
    );
  } catch (queueError) {
    console.error("[email] could not queue for retry", queueError);
  }
}

/** True when this address unsubscribed, bounced or complained. Check before every marketing or alert email. */
export async function isSuppressed(email: string): Promise<boolean> {
  const { sql } = await import("@/lib/db");
  const rows = await sql()`select 1 from email_suppressions where email = ${email.trim().toLowerCase()}`;
  return rows.length > 0;
}

/** One-click unsubscribe link for an email address (works for marketing and alerts). */
export function unsubscribeUrl(email: string): string {
  return absoluteUrl(`/api/unsubscribe?t=${encodeURIComponent(signLink("unsubscribe", email.trim().toLowerCase()))}`);
}

/**
 * Headers every marketing or alert email needs so Gmail and Yahoo show their
 * own Unsubscribe button (required for bulk senders since 2024, RFC 8058).
 */
export function unsubscribeHeaders(email: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${unsubscribeUrl(email)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

/** A plain branded layout. Pass `marketingTo` for any non-transactional email: it adds the unsubscribe link and legal footer. */
export function layout(title: string, bodyHtml: string, options: { marketingTo?: string } = {}): string {
  const footer = options.marketingTo
    ? `<p style="margin:16px 0 0;font-size:12px;color:#64748b;">${escapeHtml(SITE.legalFooter)}<br><a href="${unsubscribeUrl(
        options.marketingTo,
      )}" style="color:#64748b;">Unsubscribe</a></p>`
    : "";
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
      <tr><td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;">
          <tr><td style="padding:18px 24px;font-size:18px;font-weight:bold;border-bottom:1px solid #e2e8f0;">${escapeHtml(SITE.name)}</td></tr>
          <tr><td style="padding:24px;font-size:15px;line-height:1.6;color:#0f172a;">
            <h1 style="margin:0 0 12px;font-size:20px;">${escapeHtml(title)}</h1>
            ${bodyHtml}
            ${footer}
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}
