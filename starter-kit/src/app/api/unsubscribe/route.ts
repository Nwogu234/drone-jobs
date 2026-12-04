import { NextResponse } from "next/server";
import { readLink } from "@/lib/signed-link";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function unsubscribe(token: string | null): Promise<boolean> {
  const email = readLink("unsubscribe", token);
  if (!email) return false;
  const { error } = await getServiceClient()
    .from("email_suppressions")
    .upsert({ email: email.toLowerCase(), reason: "unsubscribed" }, { onConflict: "email", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  return true;
}

/** One click from the email footer: unsubscribes straight away, no form, no sign-in. */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("t");
  const ok = await unsubscribe(token).catch(() => false);
  const html = ok
    ? "<h1>You are unsubscribed</h1><p>You will not get these emails again.</p>"
    : "<h1>This link did not work</h1><p>Reply to any of our emails with \"unsubscribe\" and we will remove you by hand.</p>";
  return new NextResponse(`<!doctype html><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;max-width:560px;margin:40px auto;padding:0 16px">${html}</body>`, {
    status: ok ? 200 : 400,
    headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" },
  });
}

/** RFC 8058 one-click unsubscribe (the button Gmail and Yahoo show). */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("t");
  const ok = await unsubscribe(token).catch(() => false);
  return new NextResponse(null, { status: ok ? 200 : 400 });
}
