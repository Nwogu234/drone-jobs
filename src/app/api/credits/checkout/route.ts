import { NextResponse } from "next/server";
import { LAUNCH_OFFER_MONTHS, launchOfferDeadline, marketPricing, packPrice } from "@/config/credits";
import { absoluteUrl } from "@/config/site";
import { leadLinkIsFresh, pilotFromAuth } from "@/lib/bids";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import {
  createBillingPortal,
  createCreditCheckout,
  createLaunchCheckout,
  createProCheckout,
  isStripeConfigured,
} from "@/lib/stripe";
import { ConfigError, getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/**
 * Starts a Stripe payment: a credit pack (`pack`), Pro Verified (`pro`), or
 * the Founders' launch deal (`launch`), the billing portal for an existing Pro pilot (`portal`). Returns the Stripe URL.
 */
export async function POST(request: Request) {
  if (!rateLimit(`checkout:${clientIp(request)}`, 15, 10 * 60 * 1000)) return fail("Too many requests.", 429);
  if (!isStripeConfigured()) {
    return fail("Card payments are being switched on. Email us to buy credits in the meantime.", 503);
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Invalid request body.", 400);
  }

  try {
    const supabase = getServiceClient();
    const auth = await pilotFromAuth(supabase, { token: body.token, code: body.code });
    if (!auth) return fail("This link has expired.", 401);
    const { pilot } = auth;
    if (auth.briefId) {
      // Billing from a job link: never the subscription portal, and only while the job is recent (F14).
      if (body.kind === "portal") return fail("Open your pilot desk link to manage Pro.", 403);
      if (!(await leadLinkIsFresh(supabase, auth.briefId))) {
        return fail("This job link is too old to pay from. Use your pilot desk link.", 403);
      }
    }
    const back =
      typeof body.code === "string"
        ? absoluteUrl(`/lead/${body.code}`)
        : absoluteUrl(`/pilot/bids/${String(body.token)}`);
    const pricing = marketPricing(pilot.country_code);

    let url: string;
    if (body.kind === "portal") {
      if (!pilot.stripe_customer_id) return fail("No Pro subscription found.", 404);
      url = await createBillingPortal(pilot.stripe_customer_id, back);
    } else if (body.kind === "launch") {
      const deadline = launchOfferDeadline(pilot);
      if (!deadline) return fail("This offer has ended.", 410);
      if (Date.parse(deadline) - Date.now() < 35 * 60 * 1000) {
        return fail("This offer ends in under 35 minutes, too soon to start a card payment.", 410);
      }
      const { count } = await supabase
        .from("credit_ledger")
        .select("id", { count: "exact", head: true })
        .eq("external_ref", `launch:${pilot.id}:1`);
      if (count) return fail("You already have the Founders' deal.", 409);
      url = await createLaunchCheckout({
        pilotId: pilot.id,
        email: pilot.email,
        customerId: pilot.stripe_customer_id ?? null,
        months: LAUNCH_OFFER_MONTHS,
        deadline,
        amount: pricing.proMonthly,
        currency: pricing.currency,
        successUrl: `${back}?paid=pro`,
        cancelUrl: back,
      });
    } else if (body.kind === "pro") {
      url = await createProCheckout({
        pilotId: pilot.id,
        email: pilot.email,
        customerId: pilot.stripe_customer_id ?? null,
        amount: pricing.proMonthly,
        currency: pricing.currency,
        successUrl: `${back}?paid=pro`,
        cancelUrl: back,
      });
    } else {
      const choice = packPrice(String(body.pack), pilot.country_code);
      if (!choice) return fail("Choose a credit pack.", 400);
      url = await createCreditCheckout({
        pilotId: pilot.id,
        email: pilot.email,
        credits: choice.pack.credits,
        amount: choice.amount,
        currency: pricing.currency,
        successUrl: `${back}?paid=credits`,
        cancelUrl: back,
      });
    }
    return NextResponse.json({ ok: true, url });
  } catch (error) {
    if (error instanceof ConfigError) return fail("Payments are not switched on yet.", 503);
    console.error("[checkout] failed", error);
    return fail("Could not start the payment. Try again.", 500);
  }
}
