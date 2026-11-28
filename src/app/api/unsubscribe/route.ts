import { NextResponse } from "next/server";
import { prospectFromToken, suppressProspect } from "@/lib/outreach-db";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function unsubscribe(token: string | null): Promise<boolean> {
  const prospect = await prospectFromToken(token).catch(() => null);
  if (!prospect) return false;
  await suppressProspect(getServiceClient(), prospect, "unsubscribed");
  return true;
}

/** One click from the email footer: unsubscribes straight away, no form. */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("t");
  const ok = await unsubscribe(token).catch(() => false);
  const target = ok ? `/claim/done?state=unsubscribed&t=${encodeURIComponent(token ?? "")}` : "/claim/done?state=invalid";
  return NextResponse.redirect(new URL(target, request.url), 303);
}

/** RFC 8058 one-click unsubscribe (List-Unsubscribe-Post), used by mail apps. */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("t");
  const ok = await unsubscribe(token).catch(() => false);
  return new NextResponse(null, { status: ok ? 200 : 400 });
}
