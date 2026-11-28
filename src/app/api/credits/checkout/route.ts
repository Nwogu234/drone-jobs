import { NextResponse } from "next/server";
import { LAUNCH_OFFER_MONTHS, launchOfferDeadline, marketPricing, packPrice } from "@/config/credits";
import { absoluteUrl } from "@/config/site";
import { pilotFromAuth } from "@/lib/bids";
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
      if (!launchOfferDeadline(pilot)) return fail("This offer has ended.", 410);
      url = await createLaunchCheckout({
        pilotId: pilot.id,
        email: pilot.email,
        customerId: pilot.stripe_customer_id ?? null,
        months: LAUNCH_OFFER_MONTHS,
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
