import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "dj_admin_session";
export const ADMIN_COOKIE_MAX_AGE = 60 * 60 * 12; // 12 hours

function digest(value: string): Buffer {
  return createHmac("sha256", "drone-jobs-admin-compare").update(value).digest();
}

export function isAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD);
}

/** Constant-time password check against ADMIN_PASSWORD. */
export function checkAdminPassword(candidate: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !candidate) return false;
  return timingSafeEqual(digest(candidate), digest(expected));
}

/** Session token derived from the password, so changing the password logs everyone out. */
export function adminSessionToken(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return null;
  return createHmac("sha256", password).update("drone-jobs-admin-session-v1").digest("hex");
}

export function isAdminAuthenticated(): boolean {
  const expected = adminSessionToken();
  const actual = cookies().get(ADMIN_COOKIE)?.value;
  if (!expected || !actual) return false;
  return timingSafeEqual(digest(actual), digest(expected));
}
