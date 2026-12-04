import { NextResponse } from "next/server";
import { CREDITS, SUBSCRIPTION, absoluteUrl, findPack } from "@/config/kit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { readLink } from "@/lib/signed-link";
import { createBillingPortal, createCreditCheckout, createSubscriptionCheckout, isStripeConfigured } from "@/lib/stripe";
import { ConfigError, getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/**
 * Starts a Stripe payment and returns the Stripe page to send the customer to.
 * Body: { account: <signed account link token>, kind: "pack" | "subscription" | "portal", pack?: "small" }
 * The account comes from a signed private link (signLink("account", id)), never from a plain id,
 * and the price comes from config/kit.ts, never from the browser.
 */
export async function POST(request: Request) {
  if (!rateLimit(`checkout:${clientIp(request)}`, 15, 10 * 60 * 1000)) return fail("Too many requests.", 429);
  if (!isStripeConfigured()) return fail("Card payments are being switched on. Please try again soon.", 503);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Invalid request.", 400);
  }
  const accountId = readLink("account", body.account);
  if (!accountId) return fail("This link has expired.", 401);

  try {
    const supabase = getServiceClient();
    const { data: account, error } = await supabase
      .from("accounts")
      .select("id, email, stripe_customer_id")
      .eq("id", accountId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!account) return fail("Account not found.", 404);
    const back = absoluteUrl(`/account?t=${encodeURIComponent(String(body.account))}`);

    let url: string;
    if (body.kind === "portal") {
      if (!account.stripe_customer_id) return fail("No subscription found.", 404);
      url = await createBillingPortal(account.stripe_customer_id, back);
    } else if (body.kind === "subscription") {
      if (SUBSCRIPTION.monthlyPrice <= 0) return fail("Not available.", 404);
      url = await createSubscriptionCheckout({
        accountId: account.id,
        email: account.email,
        customerId: account.stripe_customer_id ?? null,
        planName: SUBSCRIPTION.name,
        amount: SUBSCRIPTION.monthlyPrice,
        currency: CREDITS.currency,
        successUrl: `${back}&paid=subscription`,
        cancelUrl: back,
      });
    } else {
      const pack = findPack(body.pack);
      if (!pack) return fail("Choose a credit pack.", 400);
      url = await createCreditCheckout({
        accountId: account.id,
        email: account.email,
        packId: pack.id,
        credits: pack.credits,
        amount: pack.price,
        currency: CREDITS.currency,
        successUrl: `${back}&paid=credits`,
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
