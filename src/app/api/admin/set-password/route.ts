import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { setActor } from "@/lib/actor";
import { hashPassword } from "@/lib/admin-auth";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  PASSWORD_LINK_COOKIE,
  memberForPasswordLink,
} from "@/lib/admin-password-link";
import { isSameOrigin } from "@/lib/client-accounts";
import { adminPasswordChangedEmail, sendEmail } from "@/lib/email";
import { clientIp, sharedRateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Saves the password chosen from an emailed link, and signs the account out everywhere. */
export async function POST(request: Request) {
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);
  if (!isSameOrigin(request)) return go("/admin");
  if (!(await sharedRateLimit(`admin-set-password:${clientIp(request)}`, 10, 15 * 60 * 1000))) {
    return go("/admin?error=locked");
  }
  const form = await request.formData().catch(() => null);
  const text = (key: string) => {
    const value = form?.get(key);
    return typeof value === "string" ? value : "";
  };
  const password = text("password");
  const retry = (error: string) => go(`/admin/set-password?error=${error}`);

  try {
    const supabase = getServiceClient();
    const member = await memberForPasswordLink(supabase, cookies().get(PASSWORD_LINK_COOKIE)?.value);
    if (!member) return go("/admin/set-password");
    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) return retry("length");
    if (password !== text("confirm")) return retry("match");

    setActor({ type: "admin", id: member.id, name: member.name });
    // Matching on session_version makes the link work once, even if it is sent twice at the same moment.
    const { data: saved, error } = await getServiceClient()
      .from("admin_users")
      .update({ password_hash: await hashPassword(password), session_version: member.session_version + 1 })
      .eq("id", member.id)
      .eq("session_version", member.session_version)
      .eq("is_active", true)
      .select("id");
    if (error) throw new Error(error.message);
    if (!saved?.length) return go("/admin/set-password");

    const outcome = await sendEmail(adminPasswordChangedEmail(member.email, member.name));
    if (!outcome.ok) console.error(`[admin-set-password] email failed: ${outcome.error}`);
    const done = go("/admin?done=password");
    done.cookies.delete(PASSWORD_LINK_COOKIE);
    return done;
  } catch (error) {
    console.error("[admin-set-password] failed", error instanceof Error ? error.message : error);
    return go("/admin?error=unavailable");
  }
}
