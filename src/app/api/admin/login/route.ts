import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  ADMIN_COOKIE_MAX_AGE,
  adminSessionToken,
  checkAdminPassword,
} from "@/lib/admin-auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function redirectTo(request: Request, path: string) {
  // 303 so the browser follows the redirect with GET after the form POST.
  return NextResponse.redirect(new URL(path, request.url), 303);
}

export async function POST(request: Request) {
  if (!rateLimit(`admin-login:${clientIp(request)}`, 10, 15 * 60 * 1000)) {
    return redirectTo(request, "/admin?error=locked");
  }

  const form = await request.formData().catch(() => null);
  const password = form?.get("password");
  const token = adminSessionToken();

  if (!token) return redirectTo(request, "/admin?error=config");
  if (typeof password !== "string" || !checkAdminPassword(password)) {
    return redirectTo(request, "/admin?error=invalid");
  }

  const response = redirectTo(request, "/admin");
  response.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_COOKIE_MAX_AGE,
  });
  return response;
}
