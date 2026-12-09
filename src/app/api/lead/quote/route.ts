import { clientEmailChoices } from "@/lib/account-settings";
import { NextResponse } from "next/server";
import { quoteCost } from "@/config/credits";
import { getMarket } from "@/config/markets";
import { formatBidPrice } from "@/lib/bids";
import { placeQuote, readLeadCode } from "@/lib/credits";
import { dashboardLinkFor } from "@/lib/client-accounts";
import { bidToClientEmail, quoteSentPilotEmail, sendEmails } from "@/lib/email";
import { haversineKm } from "@/lib/geo";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import type { JobBrief, Pilot, PublicBid } from "@/lib/types";
import { cleanMultiline } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

function wholeNumber(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value.replace(/[^\d.]/g, "")) : Number(value);
  return Number.isFinite(n) && n > 0 && n <= 100_000_000 ? Math.round(n) : null;
}

/** A pilot quotes on a job from their job link. Spends credits, then sends the quote. */
export async function POST(request: Request) {
  if (!rateLimit(`lead-quote:${clientIp(request)}`, 20, 10 * 60 * 1000)) {
    return fail("Too many requests. Wait a few minutes and try again.", 429);
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Invalid request body.", 400);
  }
  const lead = readLeadCode(body.code);
  if (!lead) return fail("This job link is not valid.", 401);
  const priceFrom = wholeNumber(body.price_from);
  if (!priceFrom) return fail("Enter your price.", 400);
  const rawTo = body.price_to === "" || body.price_to == null ? null : wholeNumber(body.price_to);
  const priceTo = rawTo && rawTo > priceFrom ? rawTo : null;
  const message = cleanMultiline(body.message, 600) || null;

  try {
    const supabase = getServiceClient();
    const [{ data: brief }, { data: pilot }] = await Promise.all([
      supabase.from("job_briefs").select("*").eq("id", lead.briefId).maybeSingle(),
      supabase.from("pilots").select("*").eq("id", lead.pilotId).maybeSingle(),
    ]);
    if (!brief || !pilot) return fail("This job is no longer available.", 404);
    const job = brief as JobBrief;
    const me = pilot as Pilot;
    // A suspended or hidden pilot cannot quote, even from an older job link.
    if (me.is_verified === false || (pilot as { suspended_at?: string | null }).suspended_at) {
      return fail("Your listing is paused, so you cannot quote right now. Reply to any of our emails if you think this is wrong.", 403);
    }
    // Nobody spends credits on a job the client has already decided (client accounts).
    const clientStatus = (job as JobBrief & { client_status?: string | null }).client_status;
    if (clientStatus === "hired") return fail("The client has already chosen a pilot for this job.", 409, { reason: "decided" });
    if (clientStatus === "closed") return fail("The client has closed this job. It no longer needs quotes.", 409, { reason: "decided" });
    const market = getMarket(job.country_code);
    const distanceKm =
      job.latitude !== null && job.longitude !== null
        ? haversineKm({ latitude: job.latitude, longitude: job.longitude }, me)
        : null;
    const cost = quoteCost(job.service_slug);

    const outcome = await placeQuote(supabase, {
      briefId: job.id,
      pilotId: me.id,
      cost,
      priceFrom,
      priceTo,
      currency: market?.currency ?? "",
      message,
      distanceKm: distanceKm === null ? null : Math.round(distanceKm * 10) / 10,
      source: "manual",
    });
    if (outcome === "insufficient") return fail(`You need ${cost} credits to quote on this job.`, 402, { reason: "insufficient" });
    if (outcome === "full") return fail("This job already has 5 quotes.", 409, { reason: "full" });
    if (outcome === "duplicate") return NextResponse.json({ ok: true, already: true });

    const bid: PublicBid = {
      pilotName: me.business_name,
      city: me.city,
      distanceKm: distanceKm === null ? null : Math.round(distanceKm),
      price: formatBidPrice(priceFrom, priceTo, job.country_code),
      message,
      certification: me.certification_level,
      insured: Boolean(me.has_commercial_insurance),
      isPro: Boolean(me.is_pro),
    };
    const dashboardUrl = await dashboardLinkFor(supabase, job.client_email);
    // The client may have turned quote emails off in their Settings; the quote still shows on their dashboard.
    const choices = await clientEmailChoices(supabase, job.client_email);
    await sendEmails([
      ...(choices.quotes ? [bidToClientEmail(job, me, bid, false, dashboardUrl)] : []),
      quoteSentPilotEmail(job, me, bid),
    ]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ConfigError) return fail("Quoting is not switched on yet.", 503);
    console.error("[lead-quote] failed", error);
    return fail("Your quote was not sent. Try again.", 500);
  }
}
