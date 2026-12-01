import { NextResponse } from "next/server";
import { sendEmail } from "@/lib/email";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Gives up on an email after this many tries (about a week of daily runs). */
const MAX_ATTEMPTS = 8;

/**
 * Sends emails that failed the first time (Resend down or slow), oldest first.
 * Runs daily with CRON_SECRET; each try is recorded so nothing is sent twice.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("email_outbox")
    .select("id, to_email, subject, html, text, reply_to, attempts")
    .is("sent_at", null)
    .lt("attempts", MAX_ATTEMPTS)
    .order("created_at")
    .limit(200);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  let sent = 0;
  let failed = 0;
  const started = Date.now();
  for (const row of data ?? []) {
    if (Date.now() - started > 250_000) break;
    // Claim the row first so two overlapping runs cannot both send it.
    const { data: claimed } = await supabase
      .from("email_outbox")
      .update({ attempts: (row.attempts as number) + 1 })
      .eq("id", row.id)
      .eq("attempts", row.attempts)
      .is("sent_at", null)
      .select("id");
    if (!claimed || claimed.length === 0) continue;
    const outcome = await sendEmail({
      to: row.to_email as string,
      subject: row.subject as string,
      html: row.html as string,
      text: row.text as string,
      replyTo: (row.reply_to as string | null) ?? undefined,
    });
    if (outcome.ok) {
      sent += 1;
      await supabase.from("email_outbox").update({ sent_at: new Date().toISOString(), last_error: null }).eq("id", row.id);
    } else {
      failed += 1;
      await supabase.from("email_outbox").update({ last_error: (outcome.error ?? "").slice(0, 500) }).eq("id", row.id);
    }
  }
  return NextResponse.json({ ok: true, sent, failed });
}
