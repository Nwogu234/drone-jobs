import { NextResponse } from "next/server";
import { LAUNCH_OFFER_MONTHS, PRO_MONTHLY_CREDITS, addMonths, jobCreditExpiry } from "@/config/credits";
import { addCredits } from "@/lib/credits";
import { verifyStripeSignature } from "@/lib/stripe";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Meta = Record<string, string> | null | undefined;

interface StripeObject {
  id: string;
  mode?: string;
  customer?: string | null;
  payment_status?: string;
  status?: string;
  metadata?: Meta;
  billing_reason?: string;
  subscription_details?: { metadata?: Meta };
  parent?: { subscription_details?: { metadata?: Meta } };
  lines?: { data?: { metadata?: Meta }[] };
}

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Stripe tells us about payments here. Credits are added once per Stripe
 * object (the ledger's unique external_ref makes repeats harmless).
 *   checkout.session.completed  credit pack paid, or Pro started
 *   invoice.paid                each Pro month: is_pro on, 30 credits
 *   customer.subscription.*     Pro ended or lapsed: is_pro off
 */
export async function POST(request: Request) {
  const payload = await request.text();
  if (!verifyStripeSignature(payload, request.headers.get("stripe-signature"))) {
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  }
  const event = JSON.parse(payload) as { type: string; data: { object: StripeObject } };
  const object = event.data.object;
  const supabase = getServiceClient();

  try {
    if (
      event.type === "checkout.session.completed" &&
      object.metadata?.kind === "job_payment" &&
      object.payment_status === "paid"
    ) {
      // Job for credits: the client paid, so the pilot gets their credits.
      const briefId = object.metadata.brief_id;
      if (briefId && UUID.test(briefId)) {
        const { data } = await supabase
          .from("job_briefs")
          .select("credit_job_pilot_id, credit_job_credits, credit_job_status")
          .eq("id", briefId)
          .maybeSingle();
        if (data?.credit_job_pilot_id && data.credit_job_status !== "cancelled") {
          await supabase
            .from("job_briefs")
            .update({ credit_job_status: "paid", credit_job_paid_at: new Date().toISOString() })
            .eq("id", briefId);
          if ((data.credit_job_credits ?? 0) > 0) {
            await addCredits(supabase, {
              pilotId: data.credit_job_pilot_id as string,
              delta: data.credit_job_credits as number,
              reason: "job",
              briefId,
              externalRef: `jobpay:${briefId}`,
              note: "Job for credits: client paid",
              expiresAt: jobCreditExpiry(),
            });
          }
        }
      }
      return NextResponse.json({ received: true });
    }

    if (event.type === "checkout.session.completed") {
      const pilotId = object.metadata?.pilot_id;
      if (!pilotId || !UUID.test(pilotId)) return NextResponse.json({ received: true });
      if (object.customer) {
        await supabase.from("pilots").update({ stripe_customer_id: object.customer }).eq("id", pilotId);
      }
      if (object.metadata?.kind === "launch" && object.payment_status === "paid") {
        const { data: current } = await supabase.from("pilots").select("pro_until").eq("id", pilotId).maybeSingle();
        // Paid twice by mistake? Extend from the current end rather than overlap.
        const start =
          current?.pro_until && Date.parse(current.pro_until as string) > Date.now() ? (current.pro_until as string) : new Date();
        const added = await addCredits(supabase, {
          pilotId,
          delta: PRO_MONTHLY_CREDITS,
          reason: "pro_monthly",
          externalRef: `launch:${object.id}:1`,
          note: "Founders' launch deal, month 1",
        });
        if (added) {
          await supabase
            .from("pilots")
            .update({
              is_pro: true,
              pro_until: addMonths(start, LAUNCH_OFFER_MONTHS).toISOString(),
              launch_offer_used_at: new Date().toISOString(),
            })
            .eq("id", pilotId);
        }
      }
      if (object.metadata?.kind === "credits" && object.payment_status === "paid") {
        const credits = Math.round(Number(object.metadata.credits));
        if (credits > 0) {
          await addCredits(supabase, {
            pilotId,
            delta: credits,
            reason: "purchase",
            externalRef: object.id,
            note: `${credits} credit pack`,
          });
        }
      }
    }

    if (event.type === "invoice.paid") {
      const meta =
        object.parent?.subscription_details?.metadata ??
        object.subscription_details?.metadata ??
        object.lines?.data?.[0]?.metadata;
      let pilotId = meta?.kind === "pro" ? meta.pilot_id : undefined;
      if (!pilotId && object.customer) {
        const { data } = await supabase.from("pilots").select("id").eq("stripe_customer_id", object.customer).maybeSingle();
        pilotId = data?.id as string | undefined;
      }
      if (pilotId && UUID.test(pilotId)) {
        await supabase
          .from("pilots")
          .update({ is_pro: true, ...(object.customer ? { stripe_customer_id: object.customer } : {}) })
          .eq("id", pilotId);
        await addCredits(supabase, {
          pilotId,
          delta: PRO_MONTHLY_CREDITS,
          reason: "pro_monthly",
          externalRef: object.id,
          note: "Pro Verified monthly credits",
        });
      }
    }

    if (event.type === "customer.subscription.deleted" || event.type === "customer.subscription.updated") {
      const pilotId = object.metadata?.kind === "pro" ? object.metadata.pilot_id : undefined;
      const active = event.type === "customer.subscription.updated" && ["active", "trialing", "past_due"].includes(object.status ?? "");
      if (pilotId && UUID.test(pilotId) && !active) {
        await supabase.from("pilots").update({ is_pro: false }).eq("id", pilotId);
      }
    }
  } catch (error) {
    console.error(`[stripe] ${event.type} failed`, error);
    // A 500 makes Stripe retry later.
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
