import { NextResponse } from "next/server";
import { absoluteUrl } from "@/config/site";
import {
  CLIENT_COOKIE,
  redeemClientLink,
  sessionCookieOptions,
  sessionCookieValue,
} from "@/lib/client-accounts";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A client opens the private link from their email: they are signed in and
 * taken to their dashboard. The first time, the account is created from their
 * latest request and they see a short welcome step.
 */
export async function GET(request: Request, { params }: { params: { token: string } }) {
  if (!rateLimit(`client-open:${clientIp(request)}`, 30, 10 * 60 * 1000)) {
    return NextResponse.redirect(absoluteUrl("/account?link=busy"), 303);
  }
  try {
    const result = await redeemClientLink(getServiceClient(), params.token);
    if (!result) return NextResponse.redirect(absoluteUrl("/account?link=expired"), 303);
    const response = NextResponse.redirect(absoluteUrl(result.isNew ? "/account?welcome=1" : "/account"), 303);
    response.cookies.set(CLIENT_COOKIE, sessionCookieValue(result.account), sessionCookieOptions);
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[account-open] failed", error);
    return NextResponse.redirect(absoluteUrl("/account?link=error"), 303);
  }
}
