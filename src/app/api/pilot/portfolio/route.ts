import { NextResponse } from "next/server";
import { del, head } from "@vercel/blob";
import { CAPTION_MAX, MAX_VIDEO_SECONDS } from "@/config/portfolio";
import { isServiceSlug } from "@/config/services";
import { pilotFromToken } from "@/lib/bids";
import { adminNotificationEmail, sendEmail } from "@/lib/email";
import { isOwnBlobUrl, isPortfolioConfigured, listPilotMedia, slotsLeft } from "@/lib/portfolio";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";
import type { Pilot } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  token?: unknown;
  action?: unknown;
  id?: unknown;
  kind?: unknown;
  url?: unknown;
  thumbUrl?: unknown;
  width?: unknown;
  height?: unknown;
  duration?: unknown;
  caption?: unknown;
  service?: unknown;
  ownsWork?: unknown;
};

function fail(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

function cleanCaption(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, CAPTION_MAX);
  return text || null;
}

function cleanInt(value: unknown, max: number): number | null {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 && n <= max ? n : null;
}

async function removeBlobs(urls: string[]) {
  try {
    await del(urls);
  } catch (error) {
    console.error("[portfolio] could not delete blobs", error);
  }
}

/**
 * The pilot desk's portfolio actions, authorised by the pilot's private desk link:
 *   add     save a photo or video the browser has just uploaded (already watermarked)
 *   caption change an item's caption or job type
 *   delete  remove an item and its files
 */
export async function POST(request: Request) {
  if (!rateLimit(`portfolio:${clientIp(request)}`, 60, 10 * 60 * 1000)) {
    return fail("Too many requests. Wait a few minutes and try again.", 429);
  }
  if (!isPortfolioConfigured()) return fail("Uploads are not switched on yet.", 503);
  const body = (await request.json().catch(() => null)) as Body | null;
  const supabase = getServiceClient();
  const pilot =
    typeof body?.token === "string" ? await pilotFromToken(supabase, body.token).catch(() => null) : null;
  if (!pilot) return fail("This link has expired. Ask for a new pilot desk link.", 401);

  const items = await listPilotMedia(supabase, pilot.id);
  if (!items) return fail("Portfolio uploads are not set up yet.", 503);

  if (body?.action === "delete" || body?.action === "caption") {
    const item = items.find((i) => i.id === body.id);
    if (!item) return fail("That item is no longer in your portfolio.", 404);
    if (body.action === "delete") {
      const { error } = await supabase.from("pilot_media").delete().eq("id", item.id).eq("pilot_id", pilot.id);
      if (error) return fail("Not deleted. Try again.", 500);
      await removeBlobs([item.url, item.thumb_url]);
      return NextResponse.json({ ok: true });
    }
    const service = typeof body.service === "string" && isServiceSlug(body.service) ? body.service : null;
    const { error } = await supabase
      .from("pilot_media")
      .update({ caption: cleanCaption(body.caption), service_slug: service })
      .eq("id", item.id)
      .eq("pilot_id", pilot.id);
    if (error) return fail("Not saved. Try again.", 500);
    return NextResponse.json({ ok: true });
  }

  if (body?.action !== "add") return fail("Action not recognised.");
  const kind = body.kind === "video" ? "video" : body.kind === "photo" ? "photo" : null;
  if (!kind || !isOwnBlobUrl(body.url, pilot.id) || !isOwnBlobUrl(body.thumbUrl, pilot.id)) {
    return fail("Upload not recognised.");
  }
  const urls = [body.url, body.thumbUrl];
  if (body.ownsWork !== true) {
    await removeBlobs(urls);
    return fail("Confirm the work is yours to show.");
  }
  if (slotsLeft(items)[kind] <= 0) {
    await removeBlobs(urls);
    return fail(kind === "video" ? "You already have a video. Delete it to add another." : "Your photo slots are full.");
  }

  let bytes = 0;
  try {
    const [main, thumb] = await Promise.all([head(body.url), head(body.thumbUrl)]);
    const mainOk = kind === "photo" ? main.contentType === "image/jpeg" : /^video\/(mp4|webm)/.test(main.contentType);
    if (!mainOk || thumb.contentType !== "image/jpeg") {
      await removeBlobs(urls);
      return fail("Upload not recognised.");
    }
    bytes = main.size + thumb.size;
  } catch (error) {
    console.error("[portfolio] uploaded file not found", error);
    return fail("The upload did not finish. Try again.");
  }

  const service = typeof body.service === "string" && isServiceSlug(body.service) ? body.service : null;
  const duration = kind === "video" ? Number(body.duration) : null;
  const row = {
    pilot_id: pilot.id,
    kind,
    url: body.url,
    thumb_url: body.thumbUrl,
    width: cleanInt(body.width, 8000),
    height: cleanInt(body.height, 8000),
    duration_s:
      duration && Number.isFinite(duration) && duration > 0
        ? Math.min(Math.round(duration * 10) / 10, MAX_VIDEO_SECONDS + 2)
        : null,
    bytes,
    caption: cleanCaption(body.caption),
    service_slug: service,
  };
  const { data, error } = await supabase.from("pilot_media").insert(row).select("*").single();
  if (error || !data) {
    console.error("[portfolio] could not save item", error?.message);
    await removeBlobs(urls);
    return fail("Not saved. Try again.", 500);
  }

  // Tell the owner, at most once an hour per pilot, so anything unsuitable can be hidden.
  const recent = items.some((i) => Date.now() - new Date(i.created_at).getTime() < 60 * 60 * 1000);
  if (!recent) await notifyAdmin(pilot, kind).catch(() => undefined);

  return NextResponse.json({ ok: true, item: data });
}

async function notifyAdmin(pilot: Pilot, kind: "photo" | "video") {
  const message = adminNotificationEmail(`Portfolio upload: ${pilot.business_name}`, [
    `${pilot.business_name} (${pilot.city}) added a ${kind} to their portfolio.`,
    "Check it looks right. You can hide anything unsuitable on the Portfolios page in the admin.",
  ]);
  if (message) await sendEmail(message);
}
