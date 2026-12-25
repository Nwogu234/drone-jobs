import { recordReferral } from "@/lib/risk-free";
import { startLaunchOfferClock } from "@/lib/alerts";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { getMarket } from "@/config/markets";
import { isServiceSlug } from "@/config/services";
import { adminNotificationEmail, pilotAlertEmail, pilotWelcomeEmail, sendEmails, type EmailMessage } from "@/lib/email";
import { FOUNDING_WELCOME_CREDITS, WELCOME_CREDITS, quoteCost } from "@/config/credits";
import { TEST_PREFIX } from "@/config/test-data";
import { SITE } from "@/config/site";
import { issuePilotLink, pilotSettingsUrl } from "@/lib/bids";
import { addCredits, leadUrl } from "@/lib/credits";
import { geocode, haversineKm } from "@/lib/geo";
import { blockInInstantly } from "@/lib/instantly";
import { claimedJobEmail } from "@/lib/job-calls";
import { claimJobInvitation } from "@/lib/job-rescue";
import { verifyJobToken } from "@/lib/outreach";
import { emailTestOf, prospectFromToken } from "@/lib/outreach-db";
import type { JobBrief, Pilot } from "@/lib/types";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import { cleanString, isEmail, normalizePhone, normalizeUrl } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number, field?: string) {
  return NextResponse.json({ ok: false, error: message, field }, { status });
}

export async function POST(request: Request) {
  if (!rateLimit(`pilots:${clientIp(request)}`, 5, 10 * 60 * 1000)) {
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
    return NextResponse.json({ ok: true });
  }

  const market = getMarket(cleanString(body.country_code, 4).toLowerCase());
  if (!market) return fail("Please choose a supported country.", 400, "country_code");

  const businessName = cleanString(body.business_name, 120);
  if (businessName.length < 2) return fail("Please enter your business name.", 400, "business_name");

  const contactName = cleanString(body.contact_name, 120);
  if (contactName.length < 2) return fail("Please enter your name.", 400, "contact_name");

  const email = cleanString(body.email, 254).toLowerCase();
  if (!isEmail(email)) return fail("Please enter a valid email address.", 400, "email");

  const rawPhone = cleanString(body.whatsapp_phone, 40);
  const whatsappPhone = normalizePhone(rawPhone);
  if (rawPhone && !whatsappPhone) {
    return fail("Please enter your WhatsApp number with the country code.", 400, "whatsapp_phone");
  }

  const city = cleanString(body.city, 100);
  if (city.length < 2) return fail("Please enter your base city.", 400, "city");

  const postalCode = cleanString(body.postal_code, 40);
  if (postalCode.length < 2) {
    return fail(`Please enter your ${market.postalCodeLabel.toLowerCase()}.`, 400, "postal_code");
  }

  const radius = Math.round(Number(body.travel_radius_km));
  const travelRadiusKm = Number.isFinite(radius) && radius > 0 ? Math.min(Math.max(radius, 5), 1000) : 50;

  const licenseId = cleanString(body.regulator_license_id, 80);
  if (licenseId.length < 3) {
    return fail(`Please enter your ${market.licenseLabel}.`, 400, "regulator_license_id");
  }

  const certification = cleanString(body.certification_level, 120);
  if (!market.certificationLevels.includes(certification)) {
    return fail("Please choose your certification level.", 400, "certification_level");
  }

  if (body.has_commercial_insurance !== true) {
    return fail(
      `Listed pilots must hold ${market.insurance}. Please confirm your cover.`,
      400,
      "has_commercial_insurance",
    );
  }

  const specialties = Array.isArray(body.specialties)
    ? Array.from(new Set(body.specialties.filter(isServiceSlug)))
    : [];
  if (specialties.length === 0) {
    return fail("Please choose at least one service you offer.", 400, "specialties");
  }

  // Job alerts on WhatsApp need a number and a clear yes.
  const whatsappOptIn = Boolean(whatsappPhone) && body.whatsapp_opt_in === true;

  const droneModels = cleanString(body.drone_models, 300);
  const rawPortfolio = cleanString(body.portfolio_url, 300);
  const portfolioUrl = normalizeUrl(rawPortfolio);
  if (rawPortfolio && !portfolioUrl) {
    return fail("Please enter a valid portfolio link, or leave it blank.", 400, "portfolio_url");
  }

  // Geocode the pilot's base so radius matching works from the first lead.
  const point = await geocode(market.code, postalCode, [`${postalCode}, ${city}`, city]);
  if (!point) {
    return fail(
      `We could not locate "${postalCode}, ${city}" in ${market.name}. Check the ${market.postalCodeLabel.toLowerCase()} and city.`,
      422,
      "postal_code",
    );
  }

  try {
    const supabase = getServiceClient();
    // Founding Pilots are the first spots in each country.
    const { count: existing, error: countError } = await supabase
      .from("pilots")
      .select("id", { count: "exact", head: true })
      .eq("country_code", market.code)
      .not("business_name", "ilike", `${TEST_PREFIX}%`);
    // A pilot who claims a pre-built profile gets the founder offer, once per
    // profile: a claim link that was already used (or whose draft was deleted)
    // counts as an ordinary signup.
    const claimedDraft = await prospectFromToken(body.claim_token).catch(() => null);
    const prospectId = claimedDraft && claimedDraft.status !== "claimed" ? claimedDraft.id : null;
    // A failed count must not hand out a founding place.
    const isFounding = Boolean(prospectId) || (!countError && existing !== null && existing < SITE.foundingSpotsPerCountry);
    const pilot = {
      id: randomUUID(),
      country_code: market.code,
      business_name: businessName,
      contact_name: contactName,
      email,
      whatsapp_phone: whatsappPhone || null,
      city,
      postal_code: postalCode,
      latitude: point.latitude,
      longitude: point.longitude,
      travel_radius_km: travelRadiusKm,
      regulator_license_id: licenseId,
      certification_level: certification,
      has_commercial_insurance: true,
      specialties,
      drone_models: droneModels || null,
      portfolio_url: portfolioUrl || null,
      is_verified: true,
      is_pro: false,
      whatsapp_opt_in: whatsappOptIn,
      whatsapp_opt_in_at: whatsappOptIn ? new Date().toISOString() : null,
    };

    const { error } = await supabase.from("pilots").insert(pilot);
    if (error) {
      if (error.code === "23505") {
        return fail("A pilot with this email is already registered.", 409, "email");
      }
      throw new Error(error.message);
    }

    // Arrived from a pre-built profile: mark it claimed so it is never emailed again.
    if (prospectId) {
      const { error: claimError } = await supabase
        .from("prospects")
        .update({ status: "claimed", claimed_at: new Date().toISOString(), claimed_pilot_id: pilot.id })
        .eq("id", prospectId)
        .neq("status", "claimed");
      if (claimError) console.error(`[pilots] could not mark prospect ${prospectId} claimed: ${claimError.message}`);
      const { data: claimedProspect } = await supabase
        .from("prospects")
        .select("business_email")
        .eq("id", prospectId)
        .maybeSingle();
      // Stop the follow-up emails in the sending tool.
      await blockInInstantly(claimedProspect?.business_email ?? null);
      if (claimedProspect?.business_email !== email) await blockInInstantly(email);
    }

    // Invited by another pilot: remember who, so they earn credits on this pilot's first payment.
    if (body.ref) await recordReferral(supabase, body.ref, pilot);

    // Private link to the pilot's automatic bid settings. Signup still
    // succeeds if it cannot be made; the pilot can ask for one later.
    let settingsUrl: string | undefined;
    try {
      settingsUrl = pilotSettingsUrl(await issuePilotLink(supabase, pilot.id));
    } catch (linkError) {
      console.error("[pilots] could not create settings link", linkError);
    }

    // Free starter credits, so a new pilot can quote on their first jobs.
    const freeCredits = isFounding ? FOUNDING_WELCOME_CREDITS : WELCOME_CREDITS;
    let creditsGiven = 0;
    try {
      const added = await addCredits(supabase, {
        pilotId: pilot.id,
        delta: freeCredits,
        reason: "welcome",
        // Keyed on the claimed profile too, so one profile can never pay out twice.
        externalRef: prospectId ? `welcome:claim:${prospectId}` : `welcome:${pilot.id}`,
        note: isFounding ? "Founding Pilot welcome credits" : "Welcome credits",
      });
      if (added) creditsGiven = freeCredits;
    } catch (creditError) {
      console.error("[pilots] could not add welcome credits", creditError);
    }


    const messages: EmailMessage[] = [pilotWelcomeEmail(pilot, settingsUrl, creditsGiven)];

    // Invited to a specific job that had no pilot: send them that job now.
    let rescuedJob: JobBrief | null = null;
    const jobId = prospectId ? verifyJobToken(body.job_token) : null;
    // The invitation is used up first, so it only works once and only if it was really sent (F23).
    if (prospectId && jobId && (await claimJobInvitation(supabase, prospectId, jobId, pilot.id).catch(() => false))) {
      const { data: jobRow } = await supabase.from("job_briefs").select("*").eq("id", jobId).maybeSingle();
      rescuedJob = (jobRow as JobBrief | null) ?? null;
      if (rescuedJob) {
        const distanceKm =
          rescuedJob.latitude !== null && rescuedJob.longitude !== null
            ? haversineKm({ latitude: rescuedJob.latitude, longitude: rescuedJob.longitude }, pilot)
            : 0;
        messages.push(
          pilotAlertEmail(rescuedJob, pilot, {
            distanceKm,
            outsideRadius: distanceKm > travelRadiusKm,
            jobUrl: leadUrl(rescuedJob.id, pilot.id),
            credits: quoteCost(rescuedJob.service_slug),
            missedAutoBid: false,
          }),
        );
      }
    }

    // In the A/B test of the first email: count the claim, and show the job that version B promised.
    const tested = prospectId ? await emailTestOf(supabase, prospectId).catch(() => null) : null;
    if (tested) {
      const { error: testError } = await supabase.from("email_tests").update({ claimed_at: new Date().toISOString() }).eq("id", tested.id);
      if (testError) console.error(`[pilots] could not count the claim in the A/B test: ${testError.message}`);
      if (tested.version === "b") {
        const foundJob = await claimedJobEmail(supabase, pilot as unknown as Pilot, tested.lead_id).catch((jobError) => {
          console.error("[pilots] could not prepare the found job email", jobError);
          return null;
        });
        if (foundJob) messages.push(foundJob);
      }
    }
    const adminCopy = adminNotificationEmail(`New pilot: ${businessName} (${city}, ${market.name})`, [
      `Contact: ${contactName} <${email}>${whatsappPhone ? `, WhatsApp ${whatsappPhone}` : ""}`,
      `Base: ${city}, ${postalCode} (radius ${travelRadiusKm} km)`,
      `Licence: ${licenseId} (${certification})`,
      `Services: ${specialties.join(", ")}`,
      `WhatsApp job alerts: ${whatsappOptIn ? "yes" : "no"}`,
      `Free credits: ${creditsGiven}${isFounding ? " (Founding Pilot)" : ""}`,
      ...(prospectId ? ["Claimed a pre-built profile: founder offer applies (5 years no commission, founder credits)."] : []),
      ...(tested ? [`A/B test: claimed from email ${tested.version === "b" ? "B (jobs first)" : "A (claim your profile)"}.`] : []),
      ...(rescuedJob ? [`Claimed from a job invitation: the brief ${rescuedJob.job_location_query} was emailed to them.`] : []),
    ]);
    if (adminCopy) messages.push(adminCopy);
    const outcomes = await sendEmails(messages);
    // The rescued job is this pilot's first job alert: start the Founders' window if it arrived (F32).
    if (rescuedJob && outcomes[1]?.ok) await startLaunchOfferClock(supabase, [pilot.id]);

    // The private desk link goes by email only, so only the owner of that mailbox can control the listing.
    return NextResponse.json({ ok: true, pilotId: pilot.id, located: point.label, credits: creditsGiven, whatsappOptIn });
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(`[pilots] ${error.message}`);
      return fail("Pilot signups are not switched on yet. Please try again shortly.", 503);
    }
    console.error("[pilots] failed to save pilot", error);
    return fail("Your listing was not saved. Try again.", 500);
  }
}
