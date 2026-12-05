import { NextResponse } from "next/server";
import { formatBidPrice } from "@/lib/bids";
import { currentClient, dashboardLinkFor, isSameOrigin } from "@/lib/client-accounts";
import {
  adminNotificationEmail,
  clientHiredEmail,
  pilotChosenEmail,
  pilotNotChosenEmail,
  sendEmails,
  type EmailMessage,
} from "@/lib/email";
import { refundCredits } from "@/config/credits";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { reverseRefundOnHire } from "@/lib/risk-free";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import type { Bid, JobBrief, Pilot } from "@/lib/types";
import { cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/**
 * The client decides on one of their requests from the dashboard:
 *   hire:   choose one pilot's quote. That pilot gets the client's details and
 *           a "you got the job" email; the other pilots who quoted are told.
 *   close:  no longer needed. Pilots who quoted are told, and get the credits
 *           half their credits come back 14 days after quoting (low-risk quoting).
 *   reopen: undo "close" (a chosen pilot cannot be undone here; the client
 *           replies to our email for that).
 * Only the client whose email is on the request can do this.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Not allowed.", 403);
  if (!rateLimit(`client-decision:${clientIp(request)}`, 20, 10 * 60 * 1000)) {
    return fail("Too many changes. Wait a few minutes and try again.", 429);
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Invalid request body.", 400);
  const action = cleanString(body.action, 10);
  const briefId = cleanString(body.brief_id, 40).toLowerCase();
  const bidId = cleanString(body.bid_id, 40).toLowerCase();
  if (!UUID_SHAPE.test(briefId)) return fail("This request was not found.", 404);
  if (action !== "hire" && action !== "close" && action !== "reopen") return fail("Unknown action.", 400);
  if (action === "hire" && !UUID_SHAPE.test(bidId)) return fail("Choose a quote.", 400);

  try {
    const supabase = getServiceClient();
    const me = await currentClient(supabase);
    if (!me) return fail("Please sign in again.", 401);

    const { data: briefRow, error: briefError } = await supabase
      .from("job_briefs")
      .select("*")
      .eq("id", briefId)
      .eq("client_email", me.email)
      .maybeSingle();
    if (briefError) throw new Error(briefError.message);
    if (!briefRow) return fail("This request was not found.", 404);
    const brief = briefRow as JobBrief & { client_status: string };

    const { data: bidRows, error: bidError } = await supabase
      .from("bids")
      .select("id, pilot_id, price_from, price_to, credits_spent")
      .eq("brief_id", brief.id);
    if (bidError) throw new Error(bidError.message);
    const bids = (bidRows ?? []) as Pick<Bid, "id" | "pilot_id" | "price_from" | "price_to" | "credits_spent">[];
    const now = new Date().toISOString();

    if (action === "reopen") {
      if (brief.client_status !== "closed") return fail("Only a closed request can be reopened.", 409);
      const { data: updated, error } = await supabase
        .from("job_briefs")
        .update({ client_status: "open", client_decided_at: null })
        .eq("id", brief.id)
        .eq("client_status", "closed")
        .select("id");
      if (error) throw new Error(error.message);
      if (!updated || updated.length === 0) return fail("This request changed. Refresh the page.", 409);
      return NextResponse.json({ ok: true, status: "open" });
    }

    if (brief.client_status !== "open") {
      return fail(
        brief.client_status === "hired" ? "You already chose a pilot for this request." : "This request is closed.",
        409,
      );
    }

    const chosen = action === "hire" ? bids.find((b) => b.id === bidId) : undefined;
    if (action === "hire" && !chosen) return fail("That quote is not on this request.", 404);

    // Only an open request changes, so a double click or two tabs cannot choose twice.
    const { data: updated, error: updateError } = await supabase
      .from("job_briefs")
      .update({
        client_status: action === "hire" ? "hired" : "closed",
        hired_bid_id: chosen?.id ?? null,
        client_decided_at: now,
      })
      .eq("id", brief.id)
      .eq("client_status", "open")
      .select("id");
    if (updateError) throw new Error(updateError.message);
    if (!updated || updated.length === 0) return fail("This request changed. Refresh the page.", 409);

    // Low-risk quoting: a pilot whose quote was already part-refunded and is then chosen gives the credits back.
    if (chosen) {
      try {
        const taken = await reverseRefundOnHire(supabase, brief.id, chosen.pilot_id);
        if (taken > 0) {
          const alert = adminNotificationEmail(`Refund reversed on ${brief.id}`, [
            `The client chose a pilot whose quote on this job had already been part-refunded.`,
            `Pilot: ${chosen.pilot_id}. ${taken} credits taken back automatically.`,
            `Usually just a late decision. If one pilot keeps doing this with the same clients, look into it.`,
          ]);
          if (alert) await sendEmails([alert]);
        }
      } catch (reverseError) {
        console.error("[client-decision] refund reversal failed", brief.id, reverseError);
      }
    }

    // Tell the pilots who quoted.
    const pilotIds = Array.from(new Set(bids.map((b) => b.pilot_id)));
    const pilots = new Map<string, Pilot>();
    if (pilotIds.length > 0) {
      const { data: pilotRows } = await supabase
        .from("pilots")
        .select("id, email, contact_name, business_name, whatsapp_phone")
        .in("id", pilotIds);
      for (const p of (pilotRows ?? []) as Pilot[]) pilots.set(p.id, p);
    }
    const messages: EmailMessage[] = [];
    if (chosen) {
      const pilot = pilots.get(chosen.pilot_id);
      const price = formatBidPrice(chosen.price_from, chosen.price_to, brief.country_code);
      if (pilot) {
        messages.push(pilotChosenEmail(brief, pilot, price));
        messages.push(
          clientHiredEmail(
            brief,
            { businessName: pilot.business_name, email: pilot.email, phone: pilot.whatsapp_phone ?? null },
            price,
            await dashboardLinkFor(supabase, me.email),
          ),
        );
      }
    }
    for (const id of pilotIds) {
      if (chosen && id === chosen.pilot_id) continue;
      const pilot = pilots.get(id);
      if (pilot) {
        const spent = bids.find((b) => b.pilot_id === id && "credits_spent" in b) as { credits_spent?: number } | undefined;
        messages.push(pilotNotChosenEmail(brief, pilot, chosen ? "other_pilot" : "closed", chosen ? 0 : refundCredits(spent?.credits_spent ?? 0)));
      }
    }
    if (messages.length > 0) await sendEmails(messages);

    return NextResponse.json({ ok: true, status: action === "hire" ? "hired" : "closed" });
  } catch (error) {
    if (error instanceof ConfigError) return fail("This is not switched on yet.", 503);
    console.error("[client-decision] failed", error);
    return fail("That did not go through. Try again.", 500);
  }
}
