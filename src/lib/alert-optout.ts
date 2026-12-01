import { createHmac, timingSafeEqual } from "crypto";
import { absoluteUrl } from "@/config/site";
import { linkSecret } from "@/lib/credits";

/**
 * One-click "stop job alert emails" links (Manus 49). Signed per pilot, so a
 * link only ever switches off that one pilot's alert emails.
 */
function sign(pilotId: string): string {
  return createHmac("sha256", linkSecret()).update("alerts-off-v1").update(pilotId).digest("base64url").slice(0, 22);
}

export function alertsOffUrl(pilotId: string): string {
  return absoluteUrl(`/api/pilot/alerts?p=${encodeURIComponent(pilotId)}&s=${sign(pilotId)}`);
}

export function verifyAlertsOff(pilotId: string | null, signature: string | null): boolean {
  if (!pilotId || !signature || !/^[0-9a-f-]{36}$/i.test(pilotId)) return false;
  let expected: string;
  try {
    expected = sign(pilotId);
  } catch {
    return false;
  }
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
