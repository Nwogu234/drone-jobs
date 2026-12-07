import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { MAX_PHOTO_BYTES, MAX_THUMB_BYTES, MAX_VIDEO_BYTES } from "@/config/portfolio";
import { pilotFromToken } from "@/lib/bids";
import { isPortfolioConfigured, listPilotMedia, portfolioPrefix, slotsLeft, storeIsFull } from "@/lib/portfolio";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the browser is about to upload. Each portfolio item is two files: the item and its thumbnail. */
type Part = "photo" | "video" | "thumb";

const LIMITS: Record<Part, { types: string[]; bytes: number }> = {
  photo: { types: ["image/jpeg"], bytes: MAX_PHOTO_BYTES },
  thumb: { types: ["image/jpeg"], bytes: MAX_THUMB_BYTES },
  video: { types: ["video/mp4", "video/webm"], bytes: MAX_VIDEO_BYTES },
};

class Refused extends Error {}

/**
 * Hands the pilot's browser a short-lived permission to upload one watermarked
 * file straight to the blob store (so big videos never pass through our server).
 * The permission only covers the pilot's own folder, the right file type and size,
 * and only while they have free portfolio slots and the store has room.
 */
export async function POST(request: Request) {
  if (!isPortfolioConfigured()) {
    return NextResponse.json({ error: "Uploads are not switched on yet." }, { status: 503 });
  }
  if (!rateLimit(`portfolio-upload:${clientIp(request)}`, 60, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many uploads. Wait a few minutes and try again." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as HandleUploadBody | null;
  if (!body || body.type !== "blob.generate-client-token") {
    return NextResponse.json({ error: "Upload not recognised." }, { status: 400 });
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const payload = JSON.parse(clientPayload ?? "{}") as { token?: unknown; part?: unknown };
        const part = payload.part as Part;
        if (!(part in LIMITS)) throw new Refused("Upload not recognised.");
        const supabase = getServiceClient();
        const pilot = typeof payload.token === "string" ? await pilotFromToken(supabase, payload.token) : null;
        if (!pilot) throw new Refused("This link has expired. Ask for a new pilot desk link.");
        if (pilot.suspended_at) throw new Refused("Your account is suspended, so uploads are off.");
        if (!pathname.startsWith(portfolioPrefix(pilot.id)) || pathname.includes("..")) {
          throw new Refused("Upload not recognised.");
        }
        if (part !== "thumb") {
          const items = await listPilotMedia(supabase, pilot.id);
          if (!items) throw new Refused("Portfolio uploads are not set up yet.");
          if (slotsLeft(items)[part] <= 0) {
            throw new Refused(part === "video" ? "You already have a video. Delete it to add another." : "Your photo slots are full. Delete one to add another.");
          }
          if (await storeIsFull(supabase)) {
            throw new Refused("Uploads are paused while we add storage. Try again in a few days.");
          }
        }
        return {
          allowedContentTypes: LIMITS[part].types,
          maximumSizeInBytes: LIMITS[part].bytes,
          addRandomSuffix: true,
          allowOverwrite: false,
          validUntil: Date.now() + 10 * 60 * 1000,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Refused) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("[portfolio] upload token failed", error);
    return NextResponse.json({ error: "Upload failed. Try again." }, { status: 500 });
  }
}
