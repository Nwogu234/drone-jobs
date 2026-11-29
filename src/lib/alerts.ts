import type { SupabaseClient } from "@supabase/supabase-js";
import { LAUNCH_OFFER_MONTHS, formatAmount, marketPricing, quoteCost } from "@/config/credits";
import { urgencyLabel } from "@/config/services";
import { briefServiceLabel } from "@/lib/brief-text";
import { leadCode, leadUrl } from "@/lib/credits";
import { pilotAlertEmail, sendEmails } from "@/lib/email";
import { DEFAULT_TRAVEL_RADIUS_KM } from "@/lib/geo";
import { sendPushToPilot } from "@/lib/push";
import { isStripeConfigured } from "@/lib/stripe";
import type { JobBrief, Pilot } from "@/lib/types";
import { sendWhatsAppJobAlert } from "@/lib/whatsapp";

type BriefForAlert = Pick<
  JobBrief,
  | "id"
  | "country_code"
  | "client_name"
  | "client_email"
  | "client_phone"
  | "job_location_query"
  | "service_slug"
  | "custom_title"
  | "urgency"
  | "project_details"
>;

/**
 * Tells pilots about a new job on every channel they have: email always,
 * WhatsApp if they opted in, and a browser alert on each device they turned
 * alerts on for. Every alert carries the pilot's own job link. Failures are
 * logged, never thrown, so a client's brief is never lost over an alert.
 */
function launchDeal(countryCode: string): string {
  return `${LAUNCH_OFFER_MONTHS} months of Pro Verified for ${formatAmount(marketPricing(countryCode).proMonthly, countryCode)}`;
}

export async function alertPilotsOfJob(
  supabase: SupabaseClient,
  brief: BriefForAlert,
  recipients: { pilot: Pilot; distanceKm: number; missedAutoBid?: boolean }[],
): Promise<void> {
  if (recipients.length === 0) return;
  const serviceLabel = briefServiceLabel(brief);
  const credits = quoteCost(brief.service_slug);
  const timing = urgencyLabel(brief.urgency);
  // The Founders' deal is only offered, and its clock only starts, once pilots can actually pay for it.
  const offerLaunchDeal = isStripeConfigured();

  await Promise.all(
    recipients.map(async ({ pilot, distanceKm, missedAutoBid }) => {
      const code = leadCode(brief.id, pilot.id);
      const url = leadUrl(brief.id, pilot.id);
      const jobs: Promise<unknown>[] = [
        sendEmails([
          pilotAlertEmail(brief, pilot, {
            distanceKm,
            outsideRadius: distanceKm > (pilot.travel_radius_km ?? DEFAULT_TRAVEL_RADIUS_KM),
            jobUrl: url,
            credits,
            missedAutoBid: Boolean(missedAutoBid),
            launchDeal: offerLaunchDeal && !pilot.launch_offer_starts_at && !pilot.is_pro ? launchDeal(pilot.country_code) : null,
          }),
        ]),
        sendPushToPilot(supabase, pilot.id, {
          title: `New job: ${serviceLabel} in ${brief.job_location_query}`,
          body: `${timing}. About ${Math.round(distanceKm)} km away. Tap to quote before other pilots.`,
          url,
          tag: `job-${brief.id}`,
        }).catch((error) => console.error("[alerts] push failed", error)),
      ];
      if (pilot.whatsapp_opt_in && pilot.whatsapp_phone) {
        jobs.push(
          sendWhatsAppJobAlert({
            to: pilot.whatsapp_phone,
            service: serviceLabel,
            area: brief.job_location_query,
            timing: timing.toLowerCase(),
            credits,
            leadCode: code,
          }).then((outcome) => {
            if (!outcome.ok && outcome.error !== "WhatsApp is not configured") {
              console.error(`[alerts] WhatsApp to pilot ${pilot.id} failed: ${outcome.error}`);
            }
          }),
        );
      }
      await Promise.all(jobs);
    }),
  );

  // The Founders' launch deal window starts at a pilot's first job alert.
  const fresh = offerLaunchDeal ? recipients.filter((r) => !r.pilot.launch_offer_starts_at).map((r) => r.pilot.id) : [];
  if (fresh.length > 0) {
    const { error } = await supabase
      .from("pilots")
      .update({ launch_offer_starts_at: new Date().toISOString() })
      .in("id", fresh)
      .is("launch_offer_starts_at", null);
    if (error) console.error("[alerts] could not start launch offer clock", error.message);
  }
}
