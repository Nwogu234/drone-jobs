import { NextResponse } from "next/server";
import { CLIENT_COOKIE, isSameOrigin } from "@/lib/client-accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Signs the client out on this browser. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ ok: false }, { status: 403 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(CLIENT_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
