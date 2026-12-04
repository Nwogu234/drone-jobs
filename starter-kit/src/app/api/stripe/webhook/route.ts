import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CREDITS, SUBSCRIPTION, findPack } from "@/config/kit";
import { addCredits } from "@/lib/credits";
import { minorUnits, stripeLiveMode, verifyStripeSignature } from "@/lib/stripe";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Meta = Record<string, string> | null | undefined;

interface StripeObject {
  id: string;
  customer?: string | null;
  subscription?: string | null;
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
const PAID_CHECKOUT_EVENTS = new Set(["checkout.session.completed", "checkout.session.async_payment_succeeded"]);

/**
 * Stripe tells us about payments here. The hardening from Hire a Drone:
 *  1. The signature is checked (and old signatures refused) before anything else.
 *  2. A test-mode event never gives anything on the live site, and the other way round.
 *  3. Nothing from the browser is trusted: the pack, its credits AND the amount
 *     paid must match config/kit.ts, or nothing is given.
 *  4. Each benefit is written once (unique external_ref), so Stripe's retries are harmless.
 *  5. A database error returns 500, so Stripe retries later instead of the payment being lost.
 *  6. A late "cancelled" message about an old subscription cannot switch off a newer one.
 *
 * In Stripe -> Developers -> Webhooks, send these events to /api/stripe/webhook:
 * checkout.session.completed, checkout.session.async_payment_succeeded,
 * invoice.paid, customer.subscription.updated, customer.subscription.deleted.
 */
export async function POST(request: Request) {
  const payload = await request.text();
  if (!verifyStripeSignature(payload, request.headers.get("stripe-signature"))) {
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  }
  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return NextResponse.json({ error: "Bad payload" }, { status: 400 });
  }
  if (typeof event.livemode === "boolean" && event.livemode !== stripeLiveMode()) {
    console.warn(`[stripe] ignored ${event.type} ${event.id}: livemode does not match the key`);
    return NextResponse.json({ received: true, ignored: "mode" });
  }
  const object = event.data.object;
  const supabase = getServiceClient();

  try {
    // Audit trail of every event (a repeat simply fails the unique id and is ignored).
    await supabase.from("stripe_events").insert({ id: event.id, type: event.type, livemode: event.livemode ?? null });

    if (PAID_CHECKOUT_EVENTS.has(event.type) && object.payment_status === "paid") {
      const kind = object.metadata?.kind;
      if (kind === "credits") await creditPack(supabase, object);
      else if (kind === "subscription") await subscriptionStarted(supabase, object);
    }
    if (event.type === "invoice.paid") await subscriptionInvoicePaid(supabase, object);
    if (event.type === "customer.subscription.deleted" || event.type === "customer.subscription.updated") {
      await subscriptionChanged(supabase, event.type, object);
    }
  } catch (error) {
    console.error(`[stripe] ${event.type} ${event.id} failed`, error);
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}

/** A credit pack. Only our own packs, at our own price, count. */
async function creditPack(supabase: SupabaseClient, object: StripeObject) {
  const accountId = object.metadata?.account_id;
  if (!accountId || !UUID.test(accountId)) return;
  const pack = findPack(object.metadata?.pack);
  const credits = Math.round(Number(object.metadata?.credits));
  if (!pack || pack.credits !== credits) {
    console.error(`[stripe] ${object.id}: unknown pack ${object.metadata?.pack} / ${object.metadata?.credits} credits`);
    return;
  }
  if (object.amount_total !== minorUnits(pack.price) || (object.currency ?? "").toLowerCase() !== CREDITS.currency) {
    // Money arrived but not the amount we expect (price changed mid-checkout?): leave it for the owner.
    console.error(`[stripe] ${object.id}: paid ${object.amount_total} ${object.currency}, pack costs ${minorUnits(pack.price)}`);
    return;
  }
  if (object.customer) {
    const { error } = await supabase.from("accounts").update({ stripe_customer_id: object.customer }).eq("id", accountId);
    if (error) throw new Error(error.message);
  }
  await addCredits(supabase, {
    accountId,
    delta: pack.credits,
    reason: "purchase",
    externalRef: object.id,
    note: `${pack.credits} credit pack`,
  });
}

/** Subscription checkout finished: remember the customer and subscription. Credits come with invoice.paid. */
async function subscriptionStarted(supabase: SupabaseClient, object: StripeObject) {
  const accountId = object.metadata?.account_id;
  if (!accountId || !UUID.test(accountId)) return;
  await saveStripeIds(supabase, accountId, object.customer ?? null, object.subscription ?? null);
}

/** Each paid month. Only invoices for OUR subscription (with our metadata) count. */
async function subscriptionInvoicePaid(supabase: SupabaseClient, object: StripeObject) {
  const meta =
    object.parent?.subscription_details?.metadata ??
    object.subscription_details?.metadata ??
    object.lines?.data?.[0]?.metadata;
  if (meta?.kind !== "subscription") return;
  const accountId = meta.account_id;
  if (!accountId || !UUID.test(accountId)) return;
  if (object.billing_reason && !["subscription_create", "subscription_cycle"].includes(object.billing_reason)) return;
  const subscription = object.parent?.subscription_details?.subscription ?? object.subscription ?? null;
  await saveStripeIds(supabase, accountId, object.customer ?? null, subscription);
  const { error } = await supabase.from("accounts").update({ is_pro: true }).eq("id", accountId);
  if (error) throw new Error(error.message);
  if (SUBSCRIPTION.monthlyCredits > 0) {
    await addCredits(supabase, {
      accountId,
      delta: SUBSCRIPTION.monthlyCredits,
      reason: "subscription",
      externalRef: object.id,
      note: `${SUBSCRIPTION.name} monthly credits`,
    });
  }
}

/** Subscription ended or lapsed. Ignores events about an older subscription. */
async function subscriptionChanged(supabase: SupabaseClient, type: string, object: StripeObject) {
  const accountId = object.metadata?.kind === "subscription" ? object.metadata.account_id : undefined;
  if (!accountId || !UUID.test(accountId)) return;
  const stillActive =
    type === "customer.subscription.updated" && ["active", "trialing", "past_due"].includes(object.status ?? "");
  if (stillActive) return;
  const { data: account, error } = await supabase
    .from("accounts")
    .select("stripe_subscription_id")
    .eq("id", accountId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!account) return;
  if (account.stripe_subscription_id && account.stripe_subscription_id !== object.id) {
    console.warn(`[stripe] ignored ${type} for old subscription ${object.id} of ${accountId}`);
    return;
  }
  const { error: updateError } = await supabase
    .from("accounts")
    .update({ is_pro: false, stripe_subscription_id: null })
    .eq("id", accountId);
  if (updateError) throw new Error(updateError.message);
}

async function saveStripeIds(supabase: SupabaseClient, accountId: string, customer: string | null, subscription: string | null) {
  const update: Record<string, string> = {};
  if (customer) update.stripe_customer_id = customer;
  if (subscription) update.stripe_subscription_id = subscription;
  if (Object.keys(update).length === 0) return;
  const { error } = await supabase.from("accounts").update(update).eq("id", accountId);
  if (error) throw new Error(error.message);
}
