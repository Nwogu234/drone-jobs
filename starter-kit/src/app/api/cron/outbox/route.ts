import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron-auth";
import { sendEmail } from "@/lib/email";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Gives up on an email after this many tries (about a week of daily runs). */
const MAX_ATTEMPTS = 8;

/** Daily: sends emails that failed the first time, oldest first. Each row is claimed first so two runs never both send it. */
export async function GET(request: Request) {
  if (!isCronRequest(request)) return new NextResponse("Unauthorized", { status: 401 });
  const db = sql();
  const rows = await db`select id, to_email, subject, html, text, reply_to, attempts from email_outbox
                        where sent_at is null and attempts < ${MAX_ATTEMPTS} order by created_at limit 200`;
  let sent = 0;
  let failed = 0;
  const started = Date.now();
  for (const row of rows) {
    if (Date.now() - started > 250_000) break;
    // Claim the row first so two overlapping runs cannot both send it.
    const claimed = await db`update email_outbox set attempts = attempts + 1
                             where id = ${row.id} and attempts = ${row.attempts} and sent_at is null returning id`;
    if (claimed.length === 0) continue;
    const outcome = await sendEmail({
      to: row.to_email as string,
      subject: row.subject as string,
      html: row.html as string,
      text: row.text as string,
      replyTo: (row.reply_to as string | null) ?? undefined,
    });
    if (outcome.ok) {
      sent += 1;
      await db`update email_outbox set sent_at = now(), last_error = null where id = ${row.id}`;
    } else {
      failed += 1;
      await db`update email_outbox set last_error = ${(outcome.error ?? "").slice(0, 500)} where id = ${row.id}`;
    }
  }
  return NextResponse.json({ ok: true, sent, failed });
}
