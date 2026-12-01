import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE } from "@/config/site";

/**
 * Browser push alerts (Web Push with VAPID keys, no third-party account).
 * Needs NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.
 */

export function isPushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let configured = false;
function setup(): boolean {
  if (configured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  // The subject must be an https: or mailto: address.
  const subject = process.env.VAPID_SUBJECT || (SITE.url.startsWith("https://") ? SITE.url : "https://drone-jobs.vercel.app");
  webpush.setVapidDetails(subject, publicKey, privateKey);
  configured = true;
  return true;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

/** Browsers' own push services. Anything else is refused, so alerts only ever go there (F29). */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
];

export function isPushServiceUrl(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.port && PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

/** Sends to every device a pilot turned alerts on for. Gone devices are removed. */
export async function sendPushToPilot(
  supabase: SupabaseClient,
  pilotId: string,
  message: PushMessage,
): Promise<number> {
  if (!setup()) return 0;
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("pilot_id", pilotId);
  if (error || !data) return 0;
  let delivered = 0;
  await Promise.all(
    data.map(async (sub) => {
      if (!isPushServiceUrl(sub.endpoint as string)) return;
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint as string, keys: { p256dh: sub.p256dh as string, auth: sub.auth as string } },
          JSON.stringify(message),
          { TTL: 60 * 60 * 6, urgency: "high" },
        );
        delivered += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await supabase.from("push_subscriptions").delete().eq("id", sub.id);
        } else {
          console.error("[push] send failed", status ?? err);
        }
      }
    }),
  );
  return delivered;
}
