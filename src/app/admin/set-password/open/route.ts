import { NextResponse } from "next/server";
import { PASSWORD_LINK_COOKIE, PASSWORD_LINK_MINUTES } from "@/lib/admin-password-link";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Where the emailed link lands. Moves the code out of the address into a private
 * cookie before any page loads, so visitor counting never records it.
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const response = NextResponse.redirect(new URL("/admin/set-password", request.url), 303);
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set(PASSWORD_LINK_COOKIE, token.slice(0, 200), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: PASSWORD_LINK_MINUTES * 60,
  });
  return response;
}
