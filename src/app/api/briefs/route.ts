import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { getOtherCountry } from "@/config/countries";
import { getMarket } from "@/config/markets";
import { getService, isUrgency } from "@/config/services";
import {
  adminNotificationEmail,
  clientConfirmationEmail,
  pilotAlertEmail,
  sendEmails,
  type EmailMessage,
} from "@/lib/email";
import { CUSTOM_JOB_MATCHES, geocode, geocodeAnywhere, matchPilots } from "@/lib/geo";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { CUSTOM_SERVICE_SLUG } from "@/lib/brief-assist";
import { briefReference } from "@/lib/brief-text";
import { isClientSuspended } from "@/lib/disputes";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import type { Pilot } from "@/lib/types";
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

  // A custom job is one the client described in their own words because it
  // was not on the list. It carries a listed service only when it plainly is that service.
  const isCustom = body.custom === true;
  const service = getService(cleanString(body.service_slug, 60));
  if (!service && !isCustom) return fail("Please choose a service.", 400, "service_slug");
  const customTitle = isCustom ? cleanString(body.custom_title, 90) || "Custom drone job" : null;
  const serviceSlug = service?.slug ?? CUSTOM_SERVICE_SLUG;
  const serviceLabel = customTitle ?? service?.shortName ?? "Custom drone job";

  const location = cleanString(body.job_location_query ?? body.location, 160);
  if (location.length < 2) return fail("Please enter a city or postcode.", 400, "location");

  const urgency = cleanString(body.urgency, 40);
  if (!isUrgency(urgency)) return fail("Please choose how soon you need the work.", 400, "urgency");

  const clientName = cleanString(body.client_name, 120);
  if (clientName.length < 2) return fail("Please enter your name.", 400, "client_name");

  const clientEmail = cleanString(body.client_email, 254).toLowerCase();
  if (!isEmail(clientEmail)) return fail("Please enter a valid email address.", 400, "client_email");

  if (await isClientSuspended(clientEmail)) {
    return fail(
      "This email address is suspended after Dispute Lab decisions, so it cannot post new jobs. Reply to any of our emails if you think this is a mistake.",
      403,
      "client_email",
    );
  }

  const rawPhone = cleanString(body.client_phone, 40);
  const clientPhone = normalizePhone(rawPhone);
  if (rawPhone && !clientPhone) {
    return fail("Please enter a valid phone number, or leave it blank.", 400, "client_phone");
  }

  const projectDetails = cleanMultiline(body.project_details, 2000);
  if (isCustom && projectDetails.length < 12) {
    return fail("Please describe the job so pilots know what to quote for.", 400, "project_details");
  }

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
        ? // A custom job that is not one of our services goes to every pilot in
          // range: a thermal specialist can still film a wedding.
          matchPilots(point, pilots, service?.slug, service ? undefined : CUSTOM_JOB_MATCHES)
        : { matches: [], usedFallback: false };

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
      service_slug: serviceSlug,
      urgency,
      project_details: projectDetails || null,
      matched_pilot_ids: matches.map((m) => m.item.id),
      // Only sent for custom jobs, so ordinary briefs do not depend on the column.
      ...(customTitle ? { custom_title: customTitle } : {}),
    };

    const { error: insertError } = await supabase.from("job_briefs").insert(brief);
    if (insertError) throw new Error(insertError.message);

    // 4. Alert matched pilots and confirm to the client.
    const messages: EmailMessage[] = matches.map((m) =>
      pilotAlertEmail(brief, m.item, m.distanceKm, usedFallback),
    );
    messages.push(clientConfirmationEmail(brief, matches.length));
    const adminCopy = adminNotificationEmail(
      market
        ? `New ${isCustom ? "custom " : ""}brief: ${serviceLabel} in ${location} (${matches.length} matched)`
        : `Hand-match needed: ${serviceLabel} in ${location}, ${countryLabel}`,
      [
        `Client: ${clientName} <${clientEmail}>${clientPhone ? `, ${clientPhone}` : ""}`,
        isCustom
          ? `Custom job (described by the client): ${serviceLabel}. ${service ? `Matched to our service: ${service.name}` : "Not one of our listed services, so it was shared with every pilot in range"}`
          : `Service: ${service?.name ?? serviceLabel}`,
        isCustom && projectDetails ? `Brief: ${projectDetails}` : "",
        `Location: ${location}, ${countryLabel}`,
        `Urgency: ${urgency}`,
        `Matched pilots: ${matches.map((m) => m.item.business_name).join(", ") || "none yet"}`,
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
      confirmationSent: Boolean(outcomes[matches.length]?.ok),
      matched: matches.length,
      usedFallback,
      handMatch: !market,
      custom: isCustom,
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
