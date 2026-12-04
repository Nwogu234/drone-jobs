import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  ADMIN_COOKIE_MAX_AGE,
  type AdminRole,
  checkAdminPassword,
  createSessionCookieValue,
  isAdminConfigured,
  verifyPassword,
} from "@/lib/admin-auth";
import { clientIp, sharedRateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function redirectTo(request: Request, path: string) {
  return NextResponse.redirect(new URL(path, request.url), 303);
}

/** Sign-in: 10 tries per 15 minutes per address, shared by every server copy. */
export async function POST(request: Request) {
  if (!(await sharedRateLimit(`admin-login:${clientIp(request)}`, 10, 15 * 60 * 1000))) {
    return redirectTo(request, "/admin?error=locked");
  }
  if (!isAdminConfigured()) return redirectTo(request, "/admin?error=config");

  const form = await request.formData().catch(() => null);
  const emailValue = form?.get("email");
  const passwordValue = form?.get("password");
  const email = typeof emailValue === "string" ? emailValue.trim().toLowerCase() : "";
  const password = typeof passwordValue === "string" ? passwordValue : "";
  if (!password) return redirectTo(request, "/admin?error=invalid");

  let role: AdminRole | null = null;
  let userId: string | null = null;
  let version = 1;

  if (!email) {
    if (checkAdminPassword(password)) role = "owner";
  } else {
    try {
      const supabase = getServiceClient();
      const { data } = await supabase
        .from("admin_users")
        .select("id, role, password_hash, session_version, is_active")
        .ilike("email", email.replace(/[\\%_]/g, (c) => `\\${c}`))
        .maybeSingle();
      if (data && data.is_active && (await verifyPassword(password, data.password_hash))) {
        role = data.role as AdminRole;
        userId = data.id;
        version = data.session_version;
        await supabase.from("admin_users").update({ last_login_at: new Date().toISOString() }).eq("id", data.id);
      }
    } catch {
      return redirectTo(request, "/admin?error=unavailable");
    }
  }

  const value = role ? createSessionCookieValue(role, userId, version) : null;
  if (!role || !value) return redirectTo(request, "/admin?error=invalid");

  const response = redirectTo(request, "/admin");
  response.cookies.set(ADMIN_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_COOKIE_MAX_AGE,
  });
  return response;
}
