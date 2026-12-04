import { NextResponse } from "next/server";
import { currentClient, isSameOrigin } from "@/lib/client-accounts";
import { pilotEarnedCreditsEmail, sendEmail } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { submitReview } from "@/lib/risk-free";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import { cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/**
 * The client rates the pilot they chose (1 to 5 stars, optional comment).
 * A 4 or 5 star rating earns the pilot free credits, within the safeguards in
 * src/lib/risk-free.ts. Only the signed-in client whose email is on the request.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Not allowed.", 403);
  if (!rateLimit(`client-review:${clientIp(request)}`, 10, 10 * 60 * 1000)) {
    return fail("Too many tries. Wait a few minutes and try again.", 429);
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Invalid request body.", 400);
  const briefId = cleanString(body.brief_id, 40).toLowerCase();
  const rating = Number(body.rating);
  const comment = cleanString(body.comment, 1000) || null;
  if (!UUID_SHAPE.test(briefId)) return fail("This request was not found.", 404);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("Choose from 1 to 5 stars.", 400);

  try {
    const supabase = getServiceClient();
    const me = await currentClient(supabase);
    if (!me) return fail("Please sign in again.", 401);
    const result = await submitReview(supabase, { email: me.email, phone: me.phone }, { briefId, rating, comment });
    if (!result.ok) return fail(result.error ?? "That did not go through.", 409);
    if (result.credits && result.pilotId) {
      const { data: pilot } = await supabase
        .from("pilots")
        .select("email, contact_name")
        .eq("id", result.pilotId)
        .maybeSingle();
      if (pilot) {
        await sendEmail(
          pilotEarnedCreditsEmail(
            pilot as { email: string; contact_name: string },
            result.credits,
            `A client you worked for gave you ${rating} stars. Great work!`,
          ),
        );
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ConfigError) return fail("This is not switched on yet.", 503);
    console.error("[client-review] failed", error);
    return fail("That did not go through. Try again.", 500);
  }
}
