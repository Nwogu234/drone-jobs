import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  ADMIN_COOKIE_MAX_AGE,
  createSessionCookieValue,
  getAdminSession,
  hashPassword,
  verifyPassword,
} from "@/lib/admin-auth";
import { clientIp, sharedRateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIN_PASSWORD = 12;

function back(request: Request, page: "profile" | "settings", query: string) {
  return NextResponse.redirect(new URL(`/admin/${page}${query}`, request.url), 303);
}

function text(form: FormData, key: string, max = 200): string {
  const value = form.get(key);
  return typeof value === "string" ? value.slice(0, max) : "";
}

/**
 * A team member's own account: change their display name, change their
 * password, or sign out on every device. The Lord admin has no database row
 * (their password is ADMIN_PASSWORD in Vercel), so these are for team members.
 */
export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  if (!form) return back(request, "settings", "?error=form");
  const action = text(form, "action");
  if (session.role === "lord" || !session.userId) return back(request, "settings", "?error=lord");
  const supabase = getServiceClient();

  if (action === "name") {
    const name = text(form, "name", 80).trim();
    if (name.length < 2) return back(request, "profile", "?error=name");
    const { error } = await supabase.from("admin_users").update({ name }).eq("id", session.userId);
    return back(request, "profile", error ? "?error=save" : "?done=name");
  }

  const { data: me } = await supabase
    .from("admin_users")
    .select("id, password_hash, session_version")
    .eq("id", session.userId)
    .maybeSingle();
  if (!me) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const nextVersion = (me.session_version as number) + 1;

  if (action === "password") {
    if (!(await sharedRateLimit(`admin-password:${clientIp(request)}`, 5, 15 * 60 * 1000))) {
      return back(request, "settings", "?error=locked");
    }
    const current = text(form, "current");
    const next = text(form, "new");
    const again = text(form, "again");
    if (!(await verifyPassword(current, me.password_hash as string))) return back(request, "settings", "?error=current");
    if (next.length < MIN_PASSWORD) return back(request, "settings", "?error=short");
    if (next !== again) return back(request, "settings", "?error=match");
    if (next === current) return back(request, "settings", "?error=same");
    const { error } = await supabase
      .from("admin_users")
      .update({ password_hash: await hashPassword(next), session_version: nextVersion })
      .eq("id", session.userId);
    if (error) return back(request, "settings", "?error=save");
    // Other devices are signed out; this one stays signed in.
    const response = back(request, "settings", "?done=password");
    const value = createSessionCookieValue(session.role, session.userId, nextVersion);
    if (value) {
      response.cookies.set(ADMIN_COOKIE, value, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: ADMIN_COOKIE_MAX_AGE,
      });
    }
    return response;
  }

  if (action === "signout-all") {
    const { error } = await supabase.from("admin_users").update({ session_version: nextVersion }).eq("id", session.userId);
    if (error) return back(request, "settings", "?error=save");
    const response = NextResponse.redirect(new URL("/admin?signedout=1", request.url), 303);
    response.cookies.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  }

  return back(request, "settings", "?error=form");
}
