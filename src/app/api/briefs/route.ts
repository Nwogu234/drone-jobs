import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { getOtherCountry } from "@/config/countries";
import { getMarket } from "@/config/markets";
import { getService, isUrgency } from "@/config/services";
import { pickAutoBids, toPublicBid, type AutoBidCandidate } from "@/lib/bids";
import {
  adminNotificationEmail,
  autoBidPilotEmail,
  bidToClientEmail,
  clientConfirmationEmail,
  pilotAlertEmail,
  sendEmails,
  type EmailMessage,
} from "@/lib/email";
import { geocode, geocodeAnywhere, matchPilots } from "@/lib/geo";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { briefReference } from "@/lib/brief-text";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import type { Pilot, PilotBidRule } from "@/lib/types";
import { cleanMultiline, cleanString, isEmail, normalizePhone } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number, field?: string) {
  return NextResponse.json({ ok: false, error: message, field }, { status });
}

export async function POST(request: Request) {
  if (!rateLimit(`briefs:${clientIp(request)}`, 8, 10 * 60 * 1000)) {
    return fail("Too many requests. Please try again in a few minutes.", 429);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Invalid request body.", 400);
  }

  // Honeypot: real visitors never fill this hidden field.
  if (cleanString(body.website, 200)) {
    return NextResponse.json({ ok: true, matched: 0, usedFallback: false });
  }

  const countryCode = cleanString(body.country_code, 4).toLowerCase();
  const market = getMarket(countryCode);
  // Countries outside the launch markets are saved for hand-matching.
  const otherCountry = market ? undefined : getOtherCountry(countryCode);
  if (!market && !otherCountry) return fail("Please choose your country.", 400, "country_code");
  const countryLabel = market?.name ?? otherCountry?.name ?? countryCode.toUpperCase();

  const service = getService(cleanString(body.service_slug, 60));
  if (!service) return fail("Please choose a service.", 400, "service_slug");

  const location = cleanString(body.job_location_query ?? body.location, 160);
  if (location.length < 2) return fail("Please enter a city or postcode.", 400, "location");

  const urgency = cleanString(body.urgency, 40);
  if (!isUrgency(urgency)) return fail("Please choose how soon you need the work.", 400, "urgency");

  const clientName = cleanString(body.client_name, 120);
  if (clientName.length < 2) return fail("Please enter your name.", 400, "client_name");

  const clientEmail = cleanString(body.client_email, 254).toLowerCase();
  if (!isEmail(clientEmail)) return fail("Please enter a valid email address.", 400, "client_email");

  const rawPhone = cleanString(body.client_phone, 40);
  const clientPhone = normalizePhone(rawPhone);
  if (rawPhone && !clientPhone) {
    return fail("Please enter a valid phone number, or leave it blank.", 400, "client_phone");
  }

  const projectDetails = cleanMultiline(body.project_details, 2000);

  // 1. Geocode the client's city / postcode.
  //    Outside the launch markets a failed lookup does not block the brief.
  //    A site the form already placed (a picked address, the visitor's current
  //    location or a checked postcode) arrives with its coordinates.
  const sentLat = typeof body.job_latitude === "number" ? body.job_latitude : NaN;
  const sentLng = typeof body.job_longitude === "number" ? body.job_longitude : NaN;
  const sentPoint =
    Number.isFinite(sentLat) && Number.isFinite(sentLng) && Math.abs(sentLat) <= 90 && Math.abs(sentLng) <= 180
      ? { latitude: sentLat, longitude: sentLng }
      : null;
  const point =
    sentPoint ??
    (market ? await geocode(market.code, location) : await geocodeAnywhere(location, countryCode));
  if (market && !point) {
    return fail(
      `We could not find "${location}" in ${countryLabel}. Try a nearby city or a full postcode.`,
      422,
      "location",
    );
  }

  try {
    const supabase = getServiceClient();

    // 2. Radius match against verified pilots in the same country.
    //    Other countries have no pilots yet, so nothing is matched automatically.
    let pilots: Pilot[] = [];
    if (market) {
      const { data: pilotRows, error: pilotError } = await supabase
        .from("pilots")
        .select("*")
        .eq("country_code", market.code)
        .eq("is_verified", true);
      if (pilotError) throw new Error(pilotError.message);
      pilots = (pilotRows ?? []) as Pilot[];
    }
    const { matches, usedFallback } =
      market && point
        ? matchPilots(point, pilots, service.slug)
        : { matches: [], usedFallback: false };

    // 2b. Automatic bids: pilots with a standing quote that fits this job.
    let autoBids: AutoBidCandidate[] = [];
    if (market && point && pilots.length > 0) {
      const { data: ruleRows, error: ruleError } = await supabase
        .from("pilot_bid_rules")
        .select("*")
        .eq("service_slug", service.slug)
        .eq("is_active", true)
        .in(
          "pilot_id",
          pilots.map((p) => p.id),
        );
      // Bids are a bonus: a failure here must not lose the client's brief.
      if (ruleError) console.error("[briefs] could not load bid rules", ruleError.message);
      autoBids = pickAutoBids(point, urgency, pilots, (ruleRows ?? []) as PilotBidRule[]);
    }
    const bidderIds = new Set(autoBids.map((b) => b.pilot.id));
    // Bidders are notified with their quote; everyone else gets the usual alert.
    const alertOnly = matches.filter((m) => !bidderIds.has(m.item.id));

    // 3. Save the brief with the matched pilot ids.
    const brief = {
      id: randomUUID(),
      country_code: countryCode,
      client_name: clientName,
      client_email: clientEmail,
      client_phone: clientPhone || null,
      job_location_query: location,
      latitude: point?.latitude ?? null,
      longitude: point?.longitude ?? null,
      service_slug: service.slug,
      urgency,
      project_details: projectDetails || null,
      matched_pilot_ids: [...autoBids.map((b) => b.pilot.id), ...alertOnly.map((m) => m.item.id)],
    };

    const { error: insertError } = await supabase.from("job_briefs").insert(brief);
    if (insertError) throw new Error(insertError.message);

    if (autoBids.length > 0) {
      const { error: bidError } = await supabase.from("bids").insert(
        autoBids.map((b) => ({
          brief_id: brief.id,
          pilot_id: b.pilot.id,
          source: "auto",
          price_from: b.rule.price_from,
          price_to: b.rule.price_to,
          currency: market?.currency ?? "",
          message: b.rule.message,
          distance_km: Math.round(b.distanceKm * 10) / 10,
        })),
      );
      if (bidError) {
        console.error("[briefs] could not save automatic bids", bidError.message);
        autoBids = [];
      }
    }
    const notifiedCount = autoBids.length + alertOnly.length;
    const publicBids = autoBids.map((b) => toPublicBid(b, countryCode));

    // 4. Alert matched pilots, send the client each automatic quote, and confirm.
    const messages: EmailMessage[] = [
      clientConfirmationEmail(brief, notifiedCount, autoBids.length),
      ...alertOnly.map((m) => pilotAlertEmail(brief, m.item, m.distanceKm, usedFallback)),
      ...autoBids.flatMap((b, i) => [
        autoBidPilotEmail(brief, b.pilot, publicBids[i]),
        bidToClientEmail(brief, b.pilot, publicBids[i]),
      ]),
    ];
    const adminCopy = adminNotificationEmail(
      market
        ? `New brief: ${service.shortName} in ${location} (${notifiedCount} notified, ${autoBids.length} instant quotes)`
        : `Hand-match needed: ${service.shortName} in ${location}, ${countryLabel}`,
      [
        `Client: ${clientName} <${clientEmail}>${clientPhone ? `, ${clientPhone}` : ""}`,
        `Service: ${service.name}`,
        `Location: ${location}, ${countryLabel}`,
        `Urgency: ${urgency}`,
        `Instant quotes: ${autoBids.map((b, i) => `${b.pilot.business_name} (${publicBids[i].price})`).join(", ") || "none"}`,
        `Also notified: ${alertOnly.map((m) => m.item.business_name).join(", ") || "none"}`,
        usedFallback ? "No pilot covered this location, so the nearest pilots were used." : "",
        market ? "" : "This country is outside the launch markets. Check the network by hand.",
      ].filter(Boolean),
    );
    if (adminCopy) messages.push(adminCopy);

    const outcomes = await sendEmails(messages);

    return NextResponse.json({
      ok: true,
      briefId: brief.id,
      reference: briefReference(brief.id),
      confirmationSent: Boolean(outcomes[0]?.ok),
      matched: notifiedCount,
      bids: publicBids,
      usedFallback,
      handMatch: !market,
      emailsSent: outcomes.filter((o) => o.ok).length,
    });
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(`[briefs] ${error.message}`);
      return fail("Quote requests are not switched on yet. Please try again shortly.", 503);
    }
    console.error("[briefs] failed to save brief", error);
    return fail("Your brief was not saved. Try again.", 500);
  }
}
