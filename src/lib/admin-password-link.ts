import { createHmac, timingSafeEqual } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { absoluteUrl } from "@/config/site";

/**
 * "Set your own password" links for admin team members. The link is signed, not
 * stored: it names the account, its session_version and an expiry. Setting a
 * password raises session_version, so a used link, and every other link sent
 * before it, stops working. So does a reset, role change or pause by the owner.
 * The owner (ADMIN_PASSWORD) has no account here, so no link can open that login.
 */

/** Holds the code from an opened link until the password is saved. */
export const PASSWORD_LINK_COOKIE = "dj_admin_password_link";
export const PASSWORD_LINK_MINUTES = 60;
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 200;

export interface PasswordLinkMember {
  id: string;
  name: string;
  email: string;
  session_version: number;
}

function sign(body: string): string | null {
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) return null;
  const key = createHmac("sha256", secret).update("drone-jobs-admin-password-link-v1").digest();
  return createHmac("sha256", key).update(body).digest("base64url");
}

/** The page address for a new link, or null when ADMIN_PASSWORD is not set. */
export function passwordLinkUrl(member: Pick<PasswordLinkMember, "id" | "session_version">): string | null {
  const expires = Math.floor(Date.now() / 1000) + PASSWORD_LINK_MINUTES * 60;
  const body = `${member.id}.${member.session_version}.${expires}`;
  const signature = sign(body);
  return signature ? absoluteUrl(`/admin/set-password/open?token=${body}.${signature}`) : null;
}

/** The account a link is for, or null when it is wrong, expired, used, or the account is paused. */
export async function memberForPasswordLink(
  supabase: SupabaseClient,
  token: unknown,
): Promise<PasswordLinkMember | null> {
  if (typeof token !== "string") return null;
  const match = /^(([0-9a-f-]{36})\.(\d{1,9})\.(\d{10}))\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return null;
  const [, body, id, version, expires, signature] = match;
  const expected = sign(body);
  if (!expected || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  if (Number(expires) * 1000 <= Date.now()) return null;
  const { data, error } = await supabase
    .from("admin_users")
    .select("id, name, email, session_version")
    .eq("id", id)
    .eq("session_version", Number(version))
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as PasswordLinkMember | null) ?? null;
}
