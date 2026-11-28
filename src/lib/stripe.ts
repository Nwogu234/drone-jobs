import { createHmac, timingSafeEqual } from "crypto";
import { SITE } from "@/config/site";

/**
 * Stripe over its REST API (no SDK), the same way email uses Resend.
 * Needs STRIPE_SECRET_KEY, and STRIPE_WEBHOOK_SECRET for /api/stripe/webhook.
 */

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

/** Flattens nested params into Stripe's form encoding, e.g. line_items[0][price_data][currency]. */
function encode(params: Record<string, unknown>, prefix = "", out = new URLSearchParams()): URLSearchParams {
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (typeof item === "object" && item !== null) encode(item as Record<string, unknown>, `${name}[${index}]`, out);
        else out.append(`${name}[${index}]`, String(item));
      });
    } else if (typeof value === "object") {
      encode(value as Record<string, unknown>, name, out);
    } else {
      out.append(name, String(value));
    }
  }
  return out;
}

async function stripePost<T>(path: string, params: Record<string, unknown>): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: encode(params),
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
  if (!response.ok || !data) {
    throw new Error(`Stripe ${response.status}: ${data?.error?.message ?? "no response"}`);
  }
  return data;
}

/** Whole currency units to Stripe's smallest unit. None of our currencies are zero-decimal. */
function minorUnits(amount: number): number {
  return Math.round(amount * 100);
}

export async function createCreditCheckout(input: {
  pilotId: string;
  email: string;
  credits: number;
  amount: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const session = await stripePost<{ url: string }>("checkout/sessions", {
    mode: "payment",
    customer_email: input.email,
    client_reference_id: input.pilotId,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: input.currency,
          unit_amount: minorUnits(input.amount),
          product_data: { name: `${input.credits} ${SITE.name} credits` },
        },
      },
    ],
    metadata: { kind: "credits", pilot_id: input.pilotId, credits: input.credits },
    payment_intent_data: { metadata: { kind: "credits", pilot_id: input.pilotId } },
  });
  return session.url;
}

export async function createProCheckout(input: {
  pilotId: string;
  email: string;
  customerId: string | null;
  amount: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const session = await stripePost<{ url: string }>("checkout/sessions", {
    mode: "subscription",
    ...(input.customerId ? { customer: input.customerId } : { customer_email: input.email }),
    client_reference_id: input.pilotId,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: input.currency,
          unit_amount: minorUnits(input.amount),
          recurring: { interval: "month" },
          product_data: { name: `${SITE.name} Pro Verified` },
        },
      },
    ],
    metadata: { kind: "pro", pilot_id: input.pilotId },
    subscription_data: { metadata: { kind: "pro", pilot_id: input.pilotId } },
  });
  return session.url;
}

/** Stripe's customer portal, where a Pro pilot can cancel or change their card. */
export async function createBillingPortal(customerId: string, returnUrl: string): Promise<string> {
  const session = await stripePost<{ url: string }>("billing_portal/sessions", {
    customer: customerId,
    return_url: returnUrl,
  });
  return session.url;
}

/**
 * Checks the Stripe-Signature header against STRIPE_WEBHOOK_SECRET.
 * Rejects events signed more than 5 minutes ago.
 */
export function verifyStripeSignature(payload: string, header: string | null): boolean {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const timestamp = parts.find(([k]) => k === "t")?.[1];
  const signatures = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!timestamp || signatures.length === 0) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest();
  return signatures.some((sig) => {
    const given = Buffer.from(sig, "hex");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/**
 * A client pays the company for a Pay with jobs job. The pilot is the
 * service provider; the company collects the fee as their payment agent.
 */
export async function createJobPaymentCheckout(input: {
  briefId: string;
  email: string;
  amount: number;
  currency: string;
  description: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const session = await stripePost<{ url: string }>("checkout/sessions", {
    mode: "payment",
    customer_email: input.email,
    client_reference_id: input.briefId,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: input.currency,
          unit_amount: minorUnits(input.amount),
          product_data: { name: input.description.slice(0, 250) },
        },
      },
    ],
    metadata: { kind: "job_payment", brief_id: input.briefId },
    payment_intent_data: { metadata: { kind: "job_payment", brief_id: input.briefId } },
  });
  return session.url;
}

/** Founders' launch deal: several months of Pro, paid once. */
export async function createLaunchCheckout(input: {
  pilotId: string;
  email: string;
  customerId: string | null;
  months: number;
  amount: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const session = await stripePost<{ url: string }>("checkout/sessions", {
    mode: "payment",
    ...(input.customerId ? { customer: input.customerId } : { customer_email: input.email, customer_creation: "always" }),
    client_reference_id: input.pilotId,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: input.currency,
          unit_amount: minorUnits(input.amount),
          product_data: { name: `${SITE.name} Pro Verified, ${input.months} months (Founders' launch deal)` },
        },
      },
    ],
    metadata: { kind: "launch", pilot_id: input.pilotId, months: input.months },
    payment_intent_data: { metadata: { kind: "launch", pilot_id: input.pilotId } },
  });
  return session.url;
}
