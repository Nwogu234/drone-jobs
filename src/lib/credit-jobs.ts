import type { SupabaseClient } from "@supabase/supabase-js";
import { creditsForJobFee, formatAmount, marketPricing, roundMoney } from "@/config/credits";
import { absoluteUrl } from "@/config/site";
import { getService } from "@/config/services";
import { leadUrl } from "@/lib/credits";
import { creditJobClientEmail, creditJobPilotEmail, freeJobOfferEmail, sendEmails } from "@/lib/email";
import { sendPushToPilot } from "@/lib/push";
import { createJobPaymentCheckout } from "@/lib/stripe";
import type { JobBrief, Pilot } from "@/lib/types";

/**
 * Job for credits. "collect": the client pays us for the job through a Stripe
 * link, and the pilot gets credits when they pay (see the Stripe webhook).
 * "redo": a free redo for an unhappy client; the pilot gets credits when an
 * admin marks it done. Sends the client and the pilot a notice either way.
 */
export async function startCreditJob(
  supabase: SupabaseClient,
  brief: JobBrief,
  pilot: Pilot,
  kind: "collect" | "redo",
  amount: number,
): Promise<{ credits: number }> {
  amount = roundMoney(amount);
  const credits = creditsForJobFee(amount, brief.country_code);
  let payment: { url: string; amount: string } | null = null;
  if (kind === "collect") {
    const url = await createJobPaymentCheckout({
      briefId: brief.id,
      pilotId: pilot.id,
      credits,
      email: brief.client_email,
      amount,
      currency: marketPricing(brief.country_code).currency,
      description: `${brief.custom_title || getService(brief.service_slug)?.shortName || "Drone job"} by ${pilot.business_name} (fee collected by payment agent)`,
      successUrl: absoluteUrl("/?paid=1"),
      cancelUrl: absoluteUrl("/"),
    });
    payment = { url, amount: formatAmount(amount, brief.country_code) };
  }
  const { error } = await supabase
    .from("job_briefs")
    .update({
      credit_job_pilot_id: pilot.id,
      credit_job_kind: kind,
      credit_job_status: kind === "collect" ? "awaiting_payment" : "assigned",
      credit_job_amount: amount,
      credit_job_credits: credits,
      credit_job_paid_at: null,
    })
    .eq("id", brief.id);
  if (error) throw new Error(error.message);
  await sendEmails([
    creditJobClientEmail(brief, pilot.business_name, kind, payment),
    creditJobPilotEmail(brief, pilot, kind, credits),
  ]);
  return { credits };
}

/**
 * Free job for credits: offers a job to every pilot it was sent to. The client
 * pays nothing; the first pilot to take it (claimFreeJob) does it, and gets
 * the credits once an admin marks it done.
 */
export async function offerFreeJob(supabase: SupabaseClient, brief: JobBrief, amount: number): Promise<number> {
  const credits = creditsForJobFee(amount, brief.country_code);
  const { error } = await supabase
    .from("job_briefs")
    .update({
      credit_job_pilot_id: null,
      credit_job_kind: "free",
      credit_job_status: "open",
      credit_job_amount: amount,
      credit_job_credits: credits,
      credit_job_paid_at: null,
    })
    .eq("id", brief.id);
  if (error) throw new Error(error.message);
  const ids = brief.matched_pilot_ids ?? [];
  if (ids.length === 0) return 0;
  const { data: pilotRows } = await supabase.from("pilots").select("id, email, contact_name").in("id", ids);
  const pilots = (pilotRows ?? []) as Pick<Pilot, "id" | "email" | "contact_name">[];
  await sendEmails(pilots.map((p) => freeJobOfferEmail(brief, p, credits, leadUrl(brief.id, p.id))));
  const label = brief.custom_title || getService(brief.service_slug)?.shortName || "Drone job";
  await Promise.all(
    pilots.map((p) =>
      sendPushToPilot(supabase, p.id, {
        title: `Earn ${credits} credits: ${label} in ${brief.job_location_query}`,
        body: "Free job for the client, paid to you in credits. First pilot to take it gets it.",
        url: leadUrl(brief.id, p.id),
        tag: `free-${brief.id}`,
      }).catch((e) => console.error("[credit-jobs] push failed", e)),
    ),
  );
  return pilots.length;
}

/** The first pilot to take an open free job gets it. Returns false if it was already taken. */
export async function claimFreeJob(supabase: SupabaseClient, brief: JobBrief, pilot: Pilot): Promise<boolean> {
  const { data, error } = await supabase
    .from("job_briefs")
    .update({ credit_job_pilot_id: pilot.id, credit_job_status: "assigned" })
    .eq("id", brief.id)
    .eq("credit_job_kind", "free")
    .eq("credit_job_status", "open")
    .is("credit_job_pilot_id", null)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) return false;
  const credits = brief.credit_job_credits ?? 0;
  await sendEmails([
    creditJobClientEmail(brief, pilot.business_name, "free"),
    creditJobPilotEmail(brief, pilot, "free", credits),
  ]);
  return true;
}
