import { NextResponse } from "next/server";
import { TEAM_FLASH_COOKIE, generatePassword, hashPassword, requireAdmin } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLES = new Set(["management", "worker", "ai_worker"]);

function back(request: Request, query = "") {
  return NextResponse.redirect(new URL(`/admin/team${query}`, request.url), 303);
}

function withFlash(response: NextResponse, flash: { name: string; email: string; password: string }) {
  response.cookies.set(TEAM_FLASH_COOKIE, Buffer.from(JSON.stringify(flash)).toString("base64url"), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin/team",
    maxAge: 120,
  });
  return response;
}

function text(form: FormData, key: string, max = 200): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Team management. Lord admin only. */
export async function POST(request: Request) {
  if (!(await requireAdmin("team"))) {
    return NextResponse.redirect(new URL("/admin", request.url), 303);
  }
  const form = await request.formData().catch(() => null);
  if (!form) return back(request, "?error=form");
  const action = text(form, "action");
  const supabase = getServiceClient();

  if (action === "add") {
    const name = text(form, "name", 80);
    const email = text(form, "email", 160).toLowerCase();
    const role = text(form, "role");
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !ROLES.has(role)) {
      return back(request, "?error=fields");
    }
    const password = generatePassword();
    const { error } = await supabase.from("admin_users").insert({
      name,
      email,
      role,
      password_hash: await hashPassword(password),
    });
    if (error) return back(request, error.code === "23505" ? "?error=exists" : "?error=save");
    return withFlash(back(request, "?done=added"), { name, email, password });
  }

  const id = text(form, "id", 64);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return back(request, "?error=form");
  const { data: member } = await supabase
    .from("admin_users")
    .select("id, name, email, session_version")
    .eq("id", id)
    .maybeSingle();
  if (!member) return back(request, "?error=missing");
  const nextVersion = member.session_version + 1;

  if (action === "reset") {
    const password = generatePassword();
    const { error } = await supabase
      .from("admin_users")
      .update({ password_hash: await hashPassword(password), session_version: nextVersion })
      .eq("id", id);
    if (error) return back(request, "?error=save");
    return withFlash(back(request, "?done=reset"), { name: member.name, email: member.email, password });
  }

  if (action === "role") {
    const role = text(form, "role");
    if (!ROLES.has(role)) return back(request, "?error=fields");
    const { error } = await supabase
      .from("admin_users")
      .update({ role, session_version: nextVersion })
      .eq("id", id);
    return back(request, error ? "?error=save" : "?done=role");
  }

  if (action === "deactivate" || action === "activate") {
    const { error } = await supabase
      .from("admin_users")
      .update({ is_active: action === "activate", session_version: nextVersion })
      .eq("id", id);
    return back(request, error ? "?error=save" : `?done=${action}d`);
  }

  if (action === "delete") {
    const { error } = await supabase.from("admin_users").delete().eq("id", id);
    return back(request, error ? "?error=save" : "?done=deleted");
  }

  return back(request, "?error=form");
}
