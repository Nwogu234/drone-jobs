import { NextResponse } from "next/server";
import {
  SIGN_IN_LINK_HOURS,
  clientLinkUrl,
  isKnownClient,
  issueClientLink,
} from "@/lib/client-accounts";
import { clientSignInEmail, sendEmail } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import { cleanString, isEmail } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Emails a client a private sign-in link to their quotes dashboard. The answer
 * is the same whether or not the email has sent a request, so the form cannot
 * be used to find out who is a client.
 */
export async function POST(request: Request) {
  if (!rateLimit(`client-link:${clientIp(request)}`, 5, 15 * 60 * 1000)) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Wait 15 minutes and try again." },
      { status: 429 },
    );
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  if (cleanString(body.website, 200)) return NextResponse.json({ ok: true });
  const email = cleanString(body.email, 254).toLowerCase();
  if (!isEmail(email)) {
    return NextResponse.json(
      { ok: false, error: "Enter the email you used when you asked for quotes." },
      { status: 400 },
    );
  }
  if (!rateLimit(`client-link-email:${email}`, 3, 60 * 60 * 1000)) {
    return NextResponse.json({ ok: true });
  }

  try {
    const supabase = getServiceClient();
    if (await isKnownClient(supabase, email)) {
      const token = await issueClientLink(supabase, email, SIGN_IN_LINK_HOURS * 60 * 60 * 1000);
      const outcome = await sendEmail(clientSignInEmail(email, clientLinkUrl(token), SIGN_IN_LINK_HOURS));
      if (!outcome.ok) console.error(`[client-link] email failed: ${outcome.error}`);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ConfigError) {
      return NextResponse.json({ ok: false, error: "This is not switched on yet." }, { status: 503 });
    }
    console.error("[client-link] failed", error);
    return NextResponse.json({ ok: false, error: "Something went wrong. Try again." }, { status: 500 });
  }
}
