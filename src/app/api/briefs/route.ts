import { clientEmailChoices } from "@/lib/account-settings";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { getOtherCountry } from "@/config/countries";
import { getMarket } from "@/config/markets";
import { getService, isUrgency } from "@/config/services";
import { quoteCost } from "@/config/credits";
import { alertPilotsOfJob, startLaunchOfferClock } from "@/lib/alerts";
import { placeQuote } from "@/lib/credits";
import { pickAutoBids, toPublicBid, type AutoBidCandidate } from "@/lib/bids";
import {
  adminNotificationEmail,
  autoBidPilotEmail,
  bidToClientEmail,
  clientConfirmationEmail,
  sendEmails,
  type EmailMessage,
} from "@/lib/email";
import { CUSTOM_JOB_MATCHES, geocode, geocodeAnywhere, matchPilots, pointInMarket } from "@/lib/geo";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isTestName } from "@/config/test-data";
import { CUSTOM_SERVICE_SLUG } from "@/lib/brief-assist";
import { briefReference } from "@/lib/brief-text";
import { isClientSuspended } from "@/lib/disputes";
import { dashboardLinkFor } from "@/lib/client-accounts";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import type { Pilot, PilotBidRule } from "@/lib/types";
import { cleanMultiline, cleanString, isEmail, normalizePhone } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number, field?: string) {
  return NextResponse.json({ ok: false, error: message, field }, { status });
}

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The answer for a job request that was already saved: same reference, nothing sent again. */
function alreadySaved(row: { id: string; matched_pilot_ids: string[] | null; country_code: string }) {
  return NextResponse.json({
    ok: true,
    already: true,
    briefId: row.id,
    reference: briefReference(row.id),
    confirmationSent: true,
    matched: row.matched_pilot_ids?.length ?? 0,
    bids: [],
    usedFallback: false,
    handMatch: !getMarket(row.country_code),
  });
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
  // A point outside the chosen country is not trusted; the address is looked up instead (F31).
  const trustedPoint = sentPoint && market && !pointInMarket(market.code, sentPoint) ? null : sentPoint;
  const point =
    trustedPoint ??
    (market ? await geocode(market.code, location) : await geocodeAnywhere(location, countryCode));
  if (market && !point) {
    return fail(
      `We could not find "${location}" in ${countryLabel}. Try a nearby city or a full postcode.`,
      422,
      "location",
    );
  }

  // A retried or double-clicked request carries the same id, so it is saved once (F07).
  const submissionId = cleanString(body.submission_id, 40).toLowerCase();
  const briefId = UUID_SHAPE.test(submissionId) ? submissionId : randomUUID();

  try {
    const supabase = getServiceClient();

    const { data: already } = await supabase
      .from("job_briefs")
      .select("id, matched_pilot_ids, country_code")
      .eq("id", briefId)
      .maybeSingle();
    if (already) return alreadySaved(already);

    // Automatic quotes cost pilots credits, so a repeat of the same job (same
    // email, service and place within a week), or a burst of jobs from one
    // address, is still sent to pilots but charges nobody automatically (F07).
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: recent } = await supabase
      .from("job_briefs")
      .select("created_at, service_slug, job_location_query")
      .eq("client_email", clientEmail)
      .gte("created_at", since)
      .limit(50);
    const recentRows = recent ?? [];
    const repeatJob = recentRows.some(
      (r) => r.service_slug === serviceSlug && String(r.job_location_query).trim().toLowerCase() === location.toLowerCase(),
    );
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const busyAddress = recentRows.filter((r) => Date.parse(r.created_at as string) > dayAgo).length >= 3;
    const allowAutoBids = !repeatJob && !busyAddress;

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
      // Test jobs only reach test pilots, and real jobs never reach them.
      const testJob = isTestName(clientName);
      pilots = ((pilotRows ?? []) as Pilot[]).filter((p) => isTestName(p.business_name) === testJob);
    }
    const { matches, usedFallback } =
      market && point
        ? // A custom job that is not one of our services goes to every pilot in
          // range: a thermal specialist can still film a wedding.
          matchPilots(point, pilots, service?.slug, service ? undefined : CUSTOM_JOB_MATCHES)
        : { matches: [], usedFallback: false };

    // 2b. Automatic bids: pilots with a standing quote that fits this job.
    let autoBids: AutoBidCandidate[] = [];
    if (market && point && service && pilots.length > 0 && allowAutoBids) {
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
      // A pilot's own weekly cap on automatic quotes (Manus 10): over it, they get an alert instead.
      const capped = autoBids.filter((b) => (b.pilot.auto_bid_weekly_cap ?? 0) > 0);
      if (capped.length > 0) {
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const over = new Set<string>();
        await Promise.all(
          capped.map(async (b) => {
            const { count } = await supabase
              .from("bids")
              .select("id", { count: "exact", head: true })
              .eq("pilot_id", b.pilot.id)
              .eq("source", "auto")
              .gte("created_at", weekAgo);
            if ((count ?? 0) >= (b.pilot.auto_bid_weekly_cap ?? 0)) over.add(b.pilot.id);
          }),
        );
        autoBids = autoBids.filter((b) => !over.has(b.pilot.id));
      }
    }
    // Everyone who hears about the job: automatic bidders plus the radius match.
    const notifyIds = new Set<string>();
    const notify: { pilot: Pilot; distanceKm: number }[] = [];
    for (const entry of [
      ...autoBids.map((b) => ({ pilot: b.pilot, distanceKm: b.distanceKm })),
      ...matches.map((m) => ({ pilot: m.item, distanceKm: m.distanceKm })),
    ]) {
      if (notifyIds.has(entry.pilot.id)) continue;
      notifyIds.add(entry.pilot.id);
      notify.push(entry);
    }

    // 3. Save the brief with the notified pilot ids.
    const brief = {
      id: briefId,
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
      matched_pilot_ids: notify.map((n) => n.pilot.id),
      // Only sent for custom jobs, so ordinary briefs do not depend on the column.
      ...(customTitle ? { custom_title: customTitle } : {}),
    };

    const { error: insertError } = await supabase.from("job_briefs").insert(brief);
    if (insertError?.code === "23505") {
      // The same request arrived twice at once; the other one is sending it.
      return alreadySaved({ id: brief.id, matched_pilot_ids: brief.matched_pilot_ids, country_code: countryCode });
    }
    if (insertError) throw new Error(insertError.message);

    // 3b. Send automatic quotes. Each one spends the pilot's credits, and a job
    //     takes at most MAX_QUOTES_PER_JOB. Pilots short of credits are alerted instead.
    const cost = quoteCost(serviceSlug);
    const placed: AutoBidCandidate[] = [];
    const shortOfCredits = new Set<string>();
    for (const candidate of autoBids) {
      try {
        const outcome = await placeQuote(supabase, {
          briefId: brief.id,
          pilotId: candidate.pilot.id,
          cost,
          priceFrom: candidate.rule.price_from,
          priceTo: candidate.rule.price_to,
          currency: market?.currency ?? "",
          message: candidate.rule.message,
          distanceKm: Math.round(candidate.distanceKm * 10) / 10,
          source: "auto",
        });
        if (outcome === "ok") placed.push(candidate);
        else if (outcome === "insufficient") shortOfCredits.add(candidate.pilot.id);
        else if (outcome === "full") break;
      } catch (bidError) {
        console.error("[briefs] could not place automatic bid", bidError);
      }
    }
    const placedIds = new Set(placed.map((b) => b.pilot.id));
    const alertOnly = notify.filter((n) => !placedIds.has(n.pilot.id));
    const notifiedCount = notify.length;
    const publicBids = placed.map((b) => toPublicBid(b, countryCode));

    // 4. Alert pilots (email, WhatsApp, browser), send the client each automatic
    //    quote, and confirm to the client.
    await alertPilotsOfJob(
      supabase,
      brief,
      alertOnly.map((n) => ({ ...n, missedAutoBid: shortOfCredits.has(n.pilot.id) })),
    );
    // One private link to the client's quotes dashboard, used in every email to them.
    const dashboardUrl = await dashboardLinkFor(supabase, clientEmail);
    // A returning client may have turned quote emails off in their Settings.
    const quoteEmailsOn = placed.length > 0 ? (await clientEmailChoices(supabase, clientEmail)).quotes : true;
    const messages: EmailMessage[] = [
      clientConfirmationEmail(brief, notifiedCount, placed.length, dashboardUrl),
      ...placed.flatMap((b, i) => [
        autoBidPilotEmail(brief, b.pilot, publicBids[i]),
        ...(quoteEmailsOn ? [bidToClientEmail(brief, b.pilot, publicBids[i], true, dashboardUrl)] : []),
      ]),
    ];
    const adminCopy = adminNotificationEmail(
      market
        ? `New ${isCustom ? "custom " : ""}brief: ${serviceLabel} in ${location} (${notifiedCount} notified, ${placed.length} instant quotes)`
        : `Hand-match needed: ${serviceLabel} in ${location}, ${countryLabel}`,
      [
        `Client: ${clientName} <${clientEmail}>${clientPhone ? `, ${clientPhone}` : ""}`,
        isCustom
          ? `Custom job (described by the client): ${serviceLabel}. ${service ? `Matched to our service: ${service.name}` : `Not one of our listed services, so it was shared with up to ${CUSTOM_JOB_MATCHES} nearest pilots in range`}`
          : `Service: ${service?.name ?? serviceLabel}`,
        allowAutoBids ? "" : repeatJob
          ? "Same email, service and place as a job in the last 7 days: no automatic quotes were charged."
          : "Three or more jobs from this email in 24 hours: no automatic quotes were charged.",
        isCustom && projectDetails ? `Brief: ${projectDetails}` : "",
        `Location: ${location}, ${countryLabel}`,
        `Urgency: ${urgency}`,
        `Instant quotes: ${placed.map((b, i) => `${b.pilot.business_name} (${publicBids[i].price})`).join(", ") || "none"}`,
        `Also notified: ${alertOnly.map((n) => n.pilot.business_name).join(", ") || "none"}`,
        usedFallback ? "No pilot covered this location, so the nearest pilots were used." : "",
        market ? "" : "This country is outside the launch markets. Check the network by hand.",
      ].filter(Boolean),
    );
    if (adminCopy) messages.push(adminCopy);

    const outcomes = await sendEmails(messages);
    // A pilot whose first job became an automatic quote has been told about it too (F32).
    await startLaunchOfferClock(
      supabase,
      placed.filter((b, i) => outcomes[1 + i * 2]?.ok && !b.pilot.launch_offer_starts_at).map((b) => b.pilot.id),
    );

    return NextResponse.json({
      ok: true,
      briefId: brief.id,
      reference: briefReference(brief.id),
      confirmationSent: Boolean(outcomes[0]?.ok),
      matched: notifiedCount,
      bids: publicBids,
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
