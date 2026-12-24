import { headers } from "next/headers";

/**
 * Who is making the change, for the activity log. The database trigger
 * private.log_activity() reads it from the x-actor header that
 * getServiceClient() adds to every write (supabase/activity-log-2026-12-24.sql).
 */
export interface Actor {
  type: "owner" | "admin" | "pilot" | "client" | "system" | "visitor";
  id?: string | null;
  name: string;
}

/** One actor per request. Next gives every request its own headers object. */
const actors = new WeakMap<object, Actor>();

/**
 * Names the person behind this request. An admin is never replaced by a pilot
 * or client: an admin who opens a pilot's private link is still the admin.
 */
export function setActor(actor: Actor): void {
  try {
    const request = headers();
    const current = actors.get(request);
    const isAdmin = current?.type === "owner" || current?.type === "admin";
    if (isAdmin && (actor.type === "pilot" || actor.type === "client")) return;
    actors.set(request, actor);
  } catch {
    // Outside a request there is nobody to name.
  }
}

/** The x-actor header value: base64 JSON, so names in any alphabet are safe in a header. */
export function actorHeader(): string {
  let actor: Actor = { type: "visitor", name: "Website visitor" };
  try {
    const request = headers();
    const known = actors.get(request);
    const cronSecret = process.env.CRON_SECRET;
    if (known) actor = known;
    else if (cronSecret && request.get("authorization") === `Bearer ${cronSecret}`) {
      actor = { type: "system", name: "Automatic daily job" };
    }
  } catch {
    actor = { type: "system", name: "Website" };
  }
  return Buffer.from(JSON.stringify({ t: actor.type, i: actor.id ?? null, n: actor.name })).toString("base64");
}
