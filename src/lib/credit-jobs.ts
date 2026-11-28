import type { SupabaseClient } from "@supabase/supabase-js";
import { creditsForJobFee, formatAmount, marketPricing } from "@/config/credits";
import { absoluteUrl } from "@/config/site";
import { getService } from "@/config/services";
import { creditJobClientEmail, creditJobPilotEmail, sendEmails } from "@/lib/email";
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
  const credits = creditsForJobFee(amount, brief.country_code);
  let payment: { url: string; amount: string } | null = null;
  if (kind === "collect") {
    const url = await createJobPaymentCheckout({
      briefId: brief.id,
      email: brief.client_email,
      amount,
      currency: marketPricing(brief.country_code).currency,
      description: `${getService(brief.service_slug)?.shortName ?? "Drone job"} by ${pilot.business_name} (fee collected by payment agent)`,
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
