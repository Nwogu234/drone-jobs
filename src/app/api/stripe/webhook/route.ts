import { NextResponse } from "next/server";
import { CREDIT_PACKS, LAUNCH_OFFER_MONTHS, PRO_MONTHLY_CREDITS, addMonths, jobCreditExpiry } from "@/config/credits";
import { setActor } from "@/lib/actor";
import { addCredits } from "@/lib/credits";
import { pilotEarnedCreditsEmail, sendEmails, type EmailMessage } from "@/lib/email";
import { rewardReferral } from "@/lib/risk-free";
import { minorUnits, refundPayment, stripeLiveMode, verifyStripeSignature } from "@/lib/stripe";
import { getServiceClient } from "@/lib/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Meta = Record<string, string> | null | undefined;

interface StripeObject {
  id: string;
  mode?: string;
  customer?: string | null;
  subscription?: string | null;
  payment_intent?: string | null;
  payment_status?: string;
  status?: string;
  amount_total?: number | null;
  currency?: string | null;
  metadata?: Meta;
  billing_reason?: string;
  subscription_details?: { metadata?: Meta };
  parent?: { subscription_details?: { metadata?: Meta; subscription?: string | null } };
  lines?: { data?: { metadata?: Meta }[] };
}

interface StripeEvent {
  id: string;
  type: string;
  livemode?: boolean;
  data: { object: StripeObject };
}

const UUID = /^[0-9a-f-]{36}$/i;

/** Checkout events that mean "the money has arrived". */
const PAID_CHECKOUT_EVENTS = new Set(["checkout.session.completed", "checkout.session.async_payment_succeeded"]);

/**
 * Stripe tells us about payments here. Every benefit is checked against what
 * we expect before it is given, and each one is written once (the ledger's
 * unique external_ref makes repeats and Stripe's retries harmless).
 *   checkout.session.completed / async_payment_succeeded
 *                               credit pack, Founders' deal, job payment
 *   invoice.paid                each Pro month: is_pro on, 30 credits
 *   customer.subscription.*     Pro ended or lapsed: is_pro off
 */
export async function POST(request: Request) {
  const payload = await request.text();
  if (!verifyStripeSignature(payload, request.headers.get("stripe-signature"))) {
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  }
  setActor({ type: "system", name: "Stripe payment" });
  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return NextResponse.json({ error: "Bad payload" }, { status: 400 });
  }
  // A test-mode event must never give benefits on the live site, or the other way round (F11).
  if (typeof event.livemode === "boolean" && event.livemode !== stripeLiveMode()) {
    console.warn(`[stripe] ignored ${event.type} ${event.id}: livemode does not match the key`);
    return NextResponse.json({ received: true, ignored: "mode" });
  }
  const object = event.data.object;
  const supabase = getServiceClient();

  try {
    if (PAID_CHECKOUT_EVENTS.has(event.type) && object.payment_status === "paid") {
      const kind = object.metadata?.kind;
      if (kind === "job_payment") await jobPayment(supabase, object);
      else if (kind === "launch") await launchDeal(supabase, object);
      else if (kind === "credits") await creditPack(supabase, object);
      else if (kind === "pro") await proStarted(supabase, object);
    }

    if (event.type === "invoice.paid") await proInvoicePaid(supabase, object);

    // A pilot's first real payment pays the pilot who invited them (once ever).
    const payer =
      PAID_CHECKOUT_EVENTS.has(event.type) && object.payment_status === "paid" && object.metadata?.kind !== "job_payment"
        ? object.metadata?.pilot_id
        : event.type === "invoice.paid"
          ? proInvoicePilot(object)
          : undefined;
    if (payer && UUID.test(payer)) await payReferral(supabase, payer);

    if (event.type === "customer.subscription.deleted" || event.type === "customer.subscription.updated") {
      await proSubscriptionChanged(supabase, event.type, object);
    }
  } catch (error) {
    console.error(`[stripe] ${event.type} ${event.id} failed`, error);
    // A 500 makes Stripe retry later; every step above is safe to repeat.
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}

/**
 * Job for credits: the client paid. Pays the pilot only if the job is still
 * waiting for this payment, for this pilot, at this price (F08, F09, G6).
 * Credits go first, then the status, so a failure is retried by Stripe.
 */
async function jobPayment(supabase: SupabaseClient, object: StripeObject) {
  const meta = object.metadata ?? {};
  const briefId = meta.brief_id;
  if (!briefId || !UUID.test(briefId)) return;
  const { data, error: lookupError } = await supabase
    .from("job_briefs")
    .select("credit_job_pilot_id, credit_job_credits, credit_job_status, credit_job_kind, credit_job_amount")
    .eq("id", briefId)
    .maybeSingle();
  // A failed lookup is retried by Stripe; only a job that truly is not there is skipped (F09).
  if (lookupError) throw new Error(lookupError.message);
  if (!data) {
    console.error(`[stripe] job payment ${object.id} for missing job ${briefId}`);
    return;
  }
  const problems: string[] = [];
  if (data.credit_job_kind !== "collect") problems.push(`kind is ${data.credit_job_kind}`);
  if (meta.pilot_id !== data.credit_job_pilot_id) problems.push("pilot changed since the link was made");
  if (data.credit_job_status !== "awaiting_payment" && data.credit_job_status !== "paid") {
    problems.push(`status is ${data.credit_job_status}`);
  }
  const expectedMinor = minorUnits(Number(data.credit_job_amount ?? 0));
  if (object.amount_total !== expectedMinor || Number(meta.amount_minor) !== expectedMinor) {
    problems.push(`paid ${object.amount_total}, job is ${expectedMinor}`);
  }
  if (Number(meta.credits) !== Number(data.credit_job_credits)) problems.push("credits changed since the link was made");
  if (problems.length > 0) {
    // Money arrived for a job that no longer matches: leave it for the owner to refund or settle by hand.
    console.error(`[stripe] job payment ${object.id} for ${briefId} not applied: ${problems.join("; ")}`);
    return;
  }
  if (data.credit_job_status === "paid") return; // Already settled (Stripe retry).
  const credits = Number(data.credit_job_credits ?? 0);
  if (credits > 0) {
    await addCredits(supabase, {
      pilotId: data.credit_job_pilot_id as string,
      delta: credits,
      reason: "job",
      briefId,
      externalRef: `jobpay:${briefId}`,
      note: `Job for credits: client paid (${object.id})`,
      expiresAt: jobCreditExpiry(),
    });
  }
  const { error } = await supabase
    .from("job_briefs")
    .update({ credit_job_status: "paid", credit_job_paid_at: new Date().toISOString() })
    .eq("id", briefId)
    .eq("credit_job_status", "awaiting_payment");
  if (error) throw new Error(error.message);
}

/**
 * Founders' launch deal: once per pilot, ever (F10). A second payment (two
 * tabs, or an old checkout page) is refunded automatically.
 */
async function launchDeal(supabase: SupabaseClient, object: StripeObject) {
  const pilotId = object.metadata?.pilot_id;
  if (!pilotId || !UUID.test(pilotId)) return;
  const ref = `launch:${pilotId}:1`;
  const { data: existing, error: ledgerError } = await supabase
    .from("credit_ledger")
    .select("note")
    .eq("external_ref", ref)
    .maybeSingle();
  if (ledgerError) throw new Error(ledgerError.message);
  if (existing && !String(existing.note ?? "").includes(object.id)) {
    console.warn(`[stripe] second Founders' deal for ${pilotId} (${object.id}): refunding`);
    if (object.payment_intent) await refundPayment(object.payment_intent, "Founders' deal already used");
    return;
  }
  if (!existing) {
    const added = await addCredits(supabase, {
      pilotId,
      delta: PRO_MONTHLY_CREDITS,
      reason: "pro_monthly",
      externalRef: ref,
      note: `Founders' launch deal, month 1 (${object.id})`,
    });
    if (!added) {
      // Two payments arrived at the same moment and the other one won.
      const { data: winner } = await supabase.from("credit_ledger").select("note").eq("external_ref", ref).maybeSingle();
      if (!String(winner?.note ?? "").includes(object.id)) {
        if (object.payment_intent) await refundPayment(object.payment_intent, "Founders' deal already used");
        return;
      }
    }
  }
  const { data: current, error: pilotError } = await supabase
    .from("pilots")
    .select("launch_offer_used_at")
    .eq("id", pilotId)
    .maybeSingle();
  if (pilotError) throw new Error(pilotError.message);
  if (!current || current.launch_offer_used_at) return; // Retry of an event already applied.
  const usedAt = new Date();
  const { error } = await supabase
    .from("pilots")
    .update({
      is_pro: true,
      pro_until: addMonths(usedAt, LAUNCH_OFFER_MONTHS).toISOString(),
      launch_offer_used_at: usedAt.toISOString(),
      ...(object.customer ? { stripe_customer_id: object.customer } : {}),
    })
    .eq("id", pilotId)
    .is("launch_offer_used_at", null);
  if (error) throw new Error(error.message);
}

function proInvoicePilot(object: StripeObject): string | undefined {
  const meta =
    object.parent?.subscription_details?.metadata ??
    object.subscription_details?.metadata ??
    object.lines?.data?.[0]?.metadata;
  return meta?.kind === "pro" ? meta.pilot_id : undefined;
}

/**
 * Referral reward on a pilot's first payment. Never fails the webhook: the
 * payment itself is already credited, and a lost referral can be added by hand.
 */
async function payReferral(supabase: SupabaseClient, pilotId: string) {
  try {
    const reward = await rewardReferral(supabase, pilotId);
    if (!reward) return;
    const ids = [pilotId, reward.referrerId];
    const { data: rows } = await supabase.from("pilots").select("id, email, contact_name, business_name").in("id", ids);
    const byId = new Map((rows ?? []).map((r) => [r.id as string, r]));
    const newPilot = byId.get(pilotId);
    const referrer = byId.get(reward.referrerId);
    const messages: EmailMessage[] = [];
    if (newPilot && reward.newPilotCredits > 0) {
      messages.push(
        pilotEarnedCreditsEmail(
          newPilot as { email: string; contact_name: string },
          reward.newPilotCredits,
          "Thanks for your first top-up. You joined with an invite, so here is your bonus.",
        ),
      );
    }
    if (referrer && reward.referrerCredits > 0) {
      messages.push(
        pilotEarnedCreditsEmail(
          referrer as { email: string; contact_name: string },
          reward.referrerCredits,
          `${String(newPilot?.business_name ?? "A pilot you invited")} joined with your invite link and made their first top-up.`,
        ),
      );
    }
    if (messages.length > 0) await sendEmails(messages);
  } catch (error) {
    console.error(`[stripe] referral reward for ${pilotId} failed`, error);
  }
}

/** A credit pack. Only our own pack sizes count; anything else is ignored. */
async function creditPack(supabase: SupabaseClient, object: StripeObject) {
  const pilotId = object.metadata?.pilot_id;
  if (!pilotId || !UUID.test(pilotId)) return;
  const credits = Math.round(Number(object.metadata?.credits));
  if (!CREDIT_PACKS.some((p) => p.credits === credits)) {
    console.error(`[stripe] credit pack ${object.id} has unknown size ${object.metadata?.credits}`);
    return;
  }
  if (object.customer) await supabase.from("pilots").update({ stripe_customer_id: object.customer }).eq("id", pilotId);
  await addCredits(supabase, {
    pilotId,
    delta: credits,
    reason: "purchase",
    externalRef: object.id,
    note: `${credits} credit pack`,
  });
}

/** Pro checkout finished: remember the customer and subscription. Credits come with invoice.paid. */
async function proStarted(supabase: SupabaseClient, object: StripeObject) {
  const pilotId = object.metadata?.pilot_id;
  if (!pilotId || !UUID.test(pilotId)) return;
  await savePilotStripeIds(supabase, pilotId, object.customer ?? null, object.subscription ?? null);
}

/**
 * Each paid Pro month. Only invoices for our Pro subscription count (F11):
 * the subscription must carry our Pro metadata, not just any invoice from the customer.
 */
async function proInvoicePaid(supabase: SupabaseClient, object: StripeObject) {
  const meta =
    object.parent?.subscription_details?.metadata ??
    object.subscription_details?.metadata ??
    object.lines?.data?.[0]?.metadata;
  if (meta?.kind !== "pro") return;
  const pilotId = meta.pilot_id;
  if (!pilotId || !UUID.test(pilotId)) return;
  if (object.billing_reason && !["subscription_create", "subscription_cycle"].includes(object.billing_reason)) return;
  const subscription = object.parent?.subscription_details?.subscription ?? object.subscription ?? null;
  await savePilotStripeIds(supabase, pilotId, object.customer ?? null, subscription);
  const { error } = await supabase.from("pilots").update({ is_pro: true }).eq("id", pilotId);
  if (error) throw new Error(error.message);
  await addCredits(supabase, {
    pilotId,
    delta: PRO_MONTHLY_CREDITS,
    reason: "pro_monthly",
    externalRef: object.id,
    note: "Pro Verified monthly credits",
  });
}

/**
 * Pro ended or lapsed. Ignores events for an older subscription (a late
 * "cancelled" must not switch off a newer one), and keeps Pro on while
 * Founders' deal months are still paid for (F11).
 */
async function proSubscriptionChanged(supabase: SupabaseClient, type: string, object: StripeObject) {
  const pilotId = object.metadata?.kind === "pro" ? object.metadata.pilot_id : undefined;
  if (!pilotId || !UUID.test(pilotId)) return;
  const active = type === "customer.subscription.updated" && ["active", "trialing", "past_due"].includes(object.status ?? "");
  if (active) return;
  const { data: pilot, error } = await supabase
    .from("pilots")
    .select("stripe_subscription_id, pro_until")
    .eq("id", pilotId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!pilot) return;
  if (pilot.stripe_subscription_id && pilot.stripe_subscription_id !== object.id) {
    console.warn(`[stripe] ignored ${type} for old subscription ${object.id} of ${pilotId}`);
    return;
  }
  const launchMonthsLeft = Boolean(pilot.pro_until && Date.parse(pilot.pro_until as string) > Date.now());
  // Forget the ended subscription; the daily job switches Pro off when any Founders' months run out.
  const { error: updateError } = await supabase
    .from("pilots")
    .update({ ...(launchMonthsLeft ? {} : { is_pro: false }), stripe_subscription_id: null })
    .eq("id", pilotId);
  if (updateError) throw new Error(updateError.message);
}

async function savePilotStripeIds(
  supabase: SupabaseClient,
  pilotId: string,
  customer: string | null,
  subscription: string | null,
) {
  const update: Record<string, string> = {};
  if (customer) update.stripe_customer_id = customer;
  if (subscription) update.stripe_subscription_id = subscription;
  if (Object.keys(update).length === 0) return;
  const { error } = await supabase.from("pilots").update(update).eq("id", pilotId);
  if (error) throw new Error(error.message);
}
