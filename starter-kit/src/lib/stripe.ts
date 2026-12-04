import { createHmac, timingSafeEqual } from "crypto";
import { SITE } from "@/config/kit";

/**
 * Stripe over its REST API (no SDK, fewer moving parts).
 * Env: STRIPE_SECRET_KEY, and STRIPE_WEBHOOK_SECRET for /api/stripe/webhook.
 *
 * Prices never come from the browser: the server picks the amount from
 * config/kit.ts and the webhook checks it again before giving anything.
 */

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

/** True for a live key (sk_live_ / rk_live_), false for a test key. */
export function stripeLiveMode(): boolean {
  return /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY ?? "");
}

/** Lets tests point the site at a fake Stripe. Never set in production. */
function stripeBase(): string {
  return process.env.STRIPE_API_BASE || "https://api.stripe.com";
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

async function stripePost<T>(path: string, params: Record<string, unknown>, options: { idempotencyKey?: string } = {}): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  const response = await fetch(`${stripeBase()}/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
    },
    body: encode(params),
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
  if (!response.ok || !data) throw new Error(`Stripe ${response.status}: ${data?.error?.message ?? "no response"}`);
  return data;
}

/** Pounds (may have pence) to pence. Rounds through cents so 149.99 is exactly 14999. */
export function minorUnits(amount: number): number {
  return Math.round(Number(amount.toFixed(2)) * 100);
}

export async function createCreditCheckout(input: {
  accountId: string;
  email: string;
  packId: string;
  credits: number;
  amount: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const session = await stripePost<{ url: string }>("checkout/sessions", {
    mode: "payment",
    customer_email: input.email,
    client_reference_id: input.accountId,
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
    metadata: { kind: "credits", account_id: input.accountId, pack: input.packId, credits: input.credits },
    payment_intent_data: { metadata: { kind: "credits", account_id: input.accountId } },
  });
  return session.url;
}

export async function createSubscriptionCheckout(input: {
  accountId: string;
  email: string;
  customerId: string | null;
  planName: string;
  amount: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const session = await stripePost<{ url: string }>("checkout/sessions", {
    mode: "subscription",
    ...(input.customerId ? { customer: input.customerId } : { customer_email: input.email }),
    client_reference_id: input.accountId,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: input.currency,
          unit_amount: minorUnits(input.amount),
          recurring: { interval: "month" },
          product_data: { name: `${SITE.name} ${input.planName}` },
        },
      },
    ],
    metadata: { kind: "subscription", account_id: input.accountId },
    subscription_data: { metadata: { kind: "subscription", account_id: input.accountId } },
  });
  return session.url;
}

/** Stripe's own page where a subscriber cancels or changes their card. */
export async function createBillingPortal(customerId: string, returnUrl: string): Promise<string> {
  const session = await stripePost<{ url: string }>("billing_portal/sessions", { customer: customerId, return_url: returnUrl });
  return session.url;
}

/** Gives a payment back in full. The idempotency key makes a webhook retry harmless. */
export async function refundPayment(paymentIntentId: string, note: string): Promise<void> {
  await stripePost(
    "refunds",
    { payment_intent: paymentIntentId, reason: "duplicate", metadata: { note: note.slice(0, 450) } },
    { idempotencyKey: `refund:${paymentIntentId}` },
  );
}

/**
 * Checks the Stripe-Signature header against STRIPE_WEBHOOK_SECRET in
 * constant time, and rejects events signed more than 5 minutes ago (replays).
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
