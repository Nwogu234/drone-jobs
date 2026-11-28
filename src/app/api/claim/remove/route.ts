import { NextResponse } from "next/server";
import { deleteProspect, prospectFromToken } from "@/lib/outreach-db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Delete this draft": removes the prospect and suppresses its email and domain. */
export async function POST(request: Request) {
  const done = (state: string) => NextResponse.redirect(new URL(`/claim/done?state=${state}`, request.url), 303);
  if (!rateLimit(`claim-remove:${clientIp(request)}`, 20, 10 * 60 * 1000)) return done("invalid");

  const form = await request.formData().catch(() => null);
  const prospect = await prospectFromToken(form?.get("t")).catch(() => null);
  if (!prospect || prospect.status === "claimed") return done("invalid");
  try {
    await deleteProspect(getServiceClient(), prospect);
    return done("removed");
  } catch (error) {
    console.error("[claim] delete failed", error);
    return done("invalid");
  }
}
