import { createHmac, timingSafeEqual } from "crypto";

/**
 * Private links without passwords (Hire a Drone uses these for pilot desks,
 * job links and one-click unsubscribe). A link carries an id plus a signature
 * made with LINK_SECRET, so nobody can guess or change one, and nothing has to
 * be stored to check it.
 *
 *   const token = signLink("unsubscribe", accountId);
 *   const id = readLink("unsubscribe", token); // null if forged or for another purpose
 *
 * The purpose stops a link made for one thing (unsubscribe) being used for
 * another (buying credits). Changing LINK_SECRET breaks every link ever sent.
 */

function secret(): string {
  const value = process.env.LINK_SECRET;
  if (!value || value.length < 32) throw new Error("LINK_SECRET is not set (use at least 32 random characters)");
  return value;
}

function signature(purpose: string, id: string): Buffer {
  return createHmac("sha256", secret()).update(`${purpose}:${id}`).digest().subarray(0, 18);
}

export function signLink(purpose: string, id: string): string {
  return `${Buffer.from(id, "utf8").toString("base64url")}.${signature(purpose, id).toString("base64url")}`;
}

export function readLink(purpose: string, token: unknown): string | null {
  if (typeof token !== "string" || token.length > 300) return null;
  const [idPart, sigPart] = token.split(".");
  if (!idPart || !sigPart) return null;
  try {
    const id = Buffer.from(idPart, "base64url").toString("utf8");
    const given = Buffer.from(sigPart, "base64url");
    const expected = signature(purpose, id);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    return id;
  } catch {
    return null;
  }
}
