import { NextResponse } from "next/server";
import { PASSWORD_LINK_MINUTES, passwordLinkUrl } from "@/lib/admin-password-link";
import { adminPasswordLinkEmail, sendEmail } from "@/lib/email";
import { clientIp, sharedRateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";
import { isEmail } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Emails a team member a link to choose their own password. It goes only to the
 * address saved on the account, and the answer is the same whether or not there
 * is an account, so the form cannot be used to find out who is on the team.
 */
export async function POST(request: Request) {
  const back = (query: string) => NextResponse.redirect(new URL(`/admin?${query}`, request.url), 303);
  if (!(await sharedRateLimit(`admin-link:${clientIp(request)}`, 5, 15 * 60 * 1000))) return back("error=locked");

  const form = await request.formData().catch(() => null);
  const value = form?.get("email");
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!isEmail(email)) return back("error=email");
  if (!(await sharedRateLimit(`admin-link-email:${email}`, 3, 60 * 60 * 1000))) return back("sent=1");

  try {
    const { data: member, error } = await getServiceClient()
      .from("admin_users")
      .select("id, name, email, session_version")
      .ilike("email", email.replace(/[\\%_]/g, (c) => `\\${c}`))
      .eq("is_active", true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const url = member ? passwordLinkUrl(member) : null;
    if (member && url) {
      const outcome = await sendEmail(adminPasswordLinkEmail(member.email, member.name, url, PASSWORD_LINK_MINUTES));
      if (!outcome.ok) console.error(`[admin-link] email failed: ${outcome.error}`);
    }
  } catch (error) {
    console.error("[admin-link] failed", error instanceof Error ? error.message : error);
    return back("error=unavailable");
  }
  return back("sent=1");
}
