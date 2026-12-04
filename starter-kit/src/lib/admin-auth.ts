import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { cookies } from "next/headers";
import { cache } from "react";
import { SITE } from "@/config/kit";
import { getServiceClient } from "@/lib/supabase";

/**
 * Admin sign-in with three roles (from Hire a Drone, where they are called
 * Lord, Management and Worker).
 *
 *   owner    Signs in with ADMIN_PASSWORD and no email. Unrestricted: money,
 *            settings and the team. Not stored in the database, so no other
 *            admin can ever change or remove the owner.
 *   manager  Own email + password (table admin_users). Day-to-day running,
 *            refunds. No money settings, no team management.
 *   worker   Own email + password. Only their task queue.
 *
 * The session cookie is signed with a key derived from ADMIN_PASSWORD, so
 * changing ADMIN_PASSWORD signs everyone out. Removing or demoting a team
 * member signs them out at once (their session_version changes).
 */

export type AdminRole = "owner" | "manager" | "worker";

export const ADMIN_COOKIE = `${SITE.cookiePrefix}_admin_session`;
export const ADMIN_COOKIE_MAX_AGE = 60 * 60 * 12; // 12 hours

export const ROLE_LABELS: Record<AdminRole, string> = {
  owner: "Owner",
  manager: "Manager",
  worker: "Worker",
};

/** What each role may do. Check with `can(session, "...")`. Add permissions as the project grows. */
const PERMISSIONS = {
  /** Day-to-day running: customers, orders, support. */
  operate: ["owner", "manager"],
  /** Give credits back for a bad lead or failed delivery. */
  refunds: ["owner", "manager"],
  /** The worker task queue (social replies, directory listings and so on). */
  tasks: ["owner", "manager", "worker"],
  /** Add, remove and change admins. */
  team: ["owner"],
  /** Money: Stripe, prices, giving free credits. */
  money: ["owner"],
  /** Site settings and keys, pinging search engines. */
  settings: ["owner"],
} as const satisfies Record<string, readonly AdminRole[]>;

export type AdminPermission = keyof typeof PERMISSIONS;

export interface AdminSession {
  role: AdminRole;
  /** admin_users.id, or null for the owner. */
  userId: string | null;
  name: string;
  email: string | null;
}

export function can(session: Pick<AdminSession, "role"> | null, permission: AdminPermission): boolean {
  if (!session) return false;
  return (PERMISSIONS[permission] as readonly AdminRole[]).includes(session.role);
}

// ---------------------------------------------------------------------------
// Passwords
// ---------------------------------------------------------------------------

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

function digest(value: string): Buffer {
  return createHmac("sha256", "kit-admin-compare").update(value).digest();
}

export function isAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD);
}

/** Constant-time check of the owner's password (ADMIN_PASSWORD). */
export function checkAdminPassword(candidate: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !candidate) return false;
  return timingSafeEqual(digest(candidate), digest(expected));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 32);
  return `scrypt$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltText, hashText] = stored.split("$");
  if (scheme !== "scrypt" || !saltText || !hashText) return false;
  const expected = Buffer.from(hashText, "base64url");
  const actual = await scrypt(password, Buffer.from(saltText, "base64url"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** A password that is easy to read out or type on a phone: 4 groups of 4. */
export function generatePassword(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(16);
  let out = "";
  for (let i = 0; i < 16; i += 1) {
    if (i > 0 && i % 4 === 0) out += "-";
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

// ---------------------------------------------------------------------------
// Session cookie
// ---------------------------------------------------------------------------

interface CookiePayload {
  r: AdminRole;
  u: string;
  v: number;
  e: number;
}

function signingKey(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return null;
  return createHmac("sha256", password).update(`${SITE.cookiePrefix}-admin-session-v1`).digest("hex");
}

function sign(body: string, key: string): string {
  return createHmac("sha256", key).update(body).digest("base64url");
}

export function createSessionCookieValue(role: AdminRole, userId: string | null, version = 1): string | null {
  const key = signingKey();
  if (!key) return null;
  const payload: CookiePayload = {
    r: role,
    u: userId ?? "",
    v: version,
    e: Math.floor(Date.now() / 1000) + ADMIN_COOKIE_MAX_AGE,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body, key)}`;
}

function readCookie(): CookiePayload | null {
  const key = signingKey();
  const raw = cookies().get(ADMIN_COOKIE)?.value;
  if (!key || !raw) return null;
  const [body, signature] = raw.split(".");
  if (!body || !signature) return null;
  if (!timingSafeEqual(digest(signature), digest(sign(body, key)))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as CookiePayload;
    if (!payload || typeof payload.e !== "number" || payload.e * 1000 < Date.now()) return null;
    if (!["owner", "manager", "worker"].includes(payload.r)) return null;
    if (payload.r !== "owner" && !payload.u) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * The signed-in admin, checked against the database on every request, so a
 * removed or demoted team member loses access straight away.
 */
export const getAdminSession = cache(async (): Promise<AdminSession | null> => {
  const payload = readCookie();
  if (!payload) return null;
  if (payload.r === "owner") return { role: "owner", userId: null, name: "Owner", email: null };
  try {
    const { data } = await getServiceClient()
      .from("admin_users")
      .select("id, name, email, role, session_version, is_active")
      .eq("id", payload.u)
      .maybeSingle();
    if (!data || !data.is_active || data.session_version !== payload.v) return null;
    return { role: data.role as AdminRole, userId: data.id, name: data.name, email: data.email };
  } catch {
    return null;
  }
});

/** Signed in, with the permission. Returns the session or null. Use in every admin page and API route. */
export async function requireAdmin(permission: AdminPermission): Promise<AdminSession | null> {
  const session = await getAdminSession();
  return can(session, permission) ? session : null;
}
