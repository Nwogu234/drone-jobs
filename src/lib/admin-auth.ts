import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { cookies } from "next/headers";
import { cache } from "react";
import { setActor } from "@/lib/actor";
import { getServiceClient } from "@/lib/supabase";

/**
 * Admin sign-in with four roles.
 *
 *   lord        The owner. Signs in with ADMIN_PASSWORD (no email). Unrestricted:
 *               money, settings, credit pricing and managing the team. Not stored
 *               in the database, so no other admin can change or remove it.
 *   management  Own email + password. Briefs, pilots, credit refunds, and
 *               assigning and checking workers. No money, settings or team management.
 *   worker      Own email + password. Only the Job Radar queue and their tasks.
 *   ai_worker   Own email + password, for an AI assistant (Muse). The Job Radar queue,
 *               the handbook, found jobs and matching, the job and pilot part of the activity log, and recording
 *               messages it sent on other websites. No team, money, settings, refunds,
 *               client contact details or sending domains.
 *
 * The session cookie is signed with a key derived from ADMIN_PASSWORD, so changing
 * ADMIN_PASSWORD signs everyone out.
 */

export type AdminRole = "lord" | "management" | "worker" | "ai_worker";

export const ADMIN_COOKIE = "dj_admin_session";
export const ADMIN_COOKIE_MAX_AGE = 60 * 60 * 12; // 12 hours
/** A new team member's password, shown once on the Team page. */
export const TEAM_FLASH_COOKIE = "dj_admin_team_flash";

export const ROLE_LABELS: Record<AdminRole, string> = {
  lord: "Lord admin",
  management: "Management admin",
  worker: "Worker admin",
  ai_worker: "AI Worker",
};

/** What each role may do. Check with `can(session, "...")`. */
const PERMISSIONS = {
  /** Job briefs, pilots, dispatch, bids. */
  dispatch: ["lord", "management"],
  /** Pilot credit refunds for fake leads. */
  refunds: ["lord", "management"],
  /** The Job Radar queue: see leads, copy replies, mark posted or skipped. */
  radar: ["lord", "management", "worker", "ai_worker"],
  /** Assign radar leads to workers and see what each worker has done. */
  manageWorkers: ["lord", "management"],
  /** Read the handbook jobs that are only for managers. */
  managerHandbook: ["lord", "management"],
  /** Ask the Manager AI questions and send the daily report. */
  assistant: ["lord", "management", "worker"],
  /** Read the activity log. Without activityAll: only job, lead and pilot entries. */
  activity: ["lord", "management", "ai_worker"],
  /** Read every activity log entry, including money, team, clients and disputes. */
  activityAll: ["lord", "management"],
  /** Found jobs and vacancies: add, correct, record a yes, match pilots. Nothing goes live from there. */
  foundJobs: ["lord", "management", "ai_worker"],
  /** Record a message sent on another website. */
  reportMessages: ["lord", "management", "ai_worker"],
  /** Add, edit and remove worker handbook entries and screenshots. Everyone can read it. */
  editHandbook: ["lord", "management"],
  /** See cold-email sending domains, run blacklist checks and retire a listed domain. */
  domains: ["lord", "management", "worker"],
  /** Add or remove sending domains. */
  manageDomains: ["lord", "management"],
  /** See the AI agents page, run the agents and resolve their findings. */
  agents: ["lord", "management"],
  /** Switch the AI agents on or off. */
  agentSwitch: ["lord"],
  /** Add, remove and change admins. */
  team: ["lord"],
  /** Money: Stripe, payouts, credit pricing and packs. */
  money: ["lord"],
  /** Site settings, keys and radar search setup. */
  settings: ["lord"],
} as const satisfies Record<string, readonly AdminRole[]>;

export type AdminPermission = keyof typeof PERMISSIONS;

export interface AdminSession {
  role: AdminRole;
  /** admin_users.id, or null for the Lord admin. */
  userId: string | null;
  name: string;
  email: string | null;
}

export function can(session: Pick<AdminSession, "role"> | null, permission: AdminPermission): boolean {
  if (!session) return false;
  return (PERMISSIONS[permission] as readonly AdminRole[]).includes(session.role);
}

export function homePathFor(role: AdminRole): string {
  return role === "worker" || role === "ai_worker" ? "/admin/radar" : "/admin";
}

// ---------------------------------------------------------------------------
// Passwords
// ---------------------------------------------------------------------------

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

function digest(value: string): Buffer {
  return createHmac("sha256", "drone-jobs-admin-compare").update(value).digest();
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

/** A password that is easy to read out loud or type on a phone: 4 groups of 4. */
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
  /** role */
  r: AdminRole;
  /** admin_users.id, empty for lord */
  u: string;
  /** session_version */
  v: number;
  /** expiry, unix seconds */
  e: number;
}

function signingKey(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return null;
  return createHmac("sha256", password).update("drone-jobs-admin-session-v2").digest("hex");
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
    if (!(payload.r in ROLE_LABELS)) return null;
    if (payload.r !== "lord" && !payload.u) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * The signed-in admin, checked against the database (so a removed or
 * demoted team member loses access straight away). Use this in admin pages
 * and API routes.
 */
export const getAdminSession = cache(async (): Promise<AdminSession | null> => {
  const payload = readCookie();
  if (!payload) return null;
  if (payload.r === "lord") {
    setActor({ type: "owner", name: "Owner" });
    return { role: "lord", userId: null, name: "Lord admin", email: null };
  }
  try {
    const { data } = await getServiceClient()
      .from("admin_users")
      .select("id, name, email, role, session_version, is_active")
      .eq("id", payload.u)
      .maybeSingle();
    if (!data || !data.is_active || data.session_version !== payload.v) return null;
    setActor({ type: "admin", id: data.id, name: data.name });
    return { role: data.role as AdminRole, userId: data.id, name: data.name, email: data.email };
  } catch {
    return null;
  }
});

/** Signed in, with the permission. Returns the session or null. */
export async function requireAdmin(permission: AdminPermission): Promise<AdminSession | null> {
  const session = await getAdminSession();
  return can(session, permission) ? session : null;
}

/**
 * Dispatch access (Lord or Management), checked against the database on every
 * call, so a removed, demoted or reset team member loses access straight away.
 */
export async function isDispatchAdmin(): Promise<boolean> {
  return Boolean(await requireAdmin("dispatch"));
}

/** Synchronous check that the owner (Lord admin) is signed in. Use for money and settings. */
export function isLordAdmin(): boolean {
  return readCookie()?.r === "lord";
}
