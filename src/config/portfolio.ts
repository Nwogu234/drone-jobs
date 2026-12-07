/**
 * Pilot portfolios: photos and short videos of past jobs, shown on the pilot's
 * public profile. Every file is watermarked on the pilot's own device before it
 * is uploaded (src/lib/watermark.ts), so only the watermarked copy is stored.
 *
 * Files live in Vercel Blob. The free Hobby allowance is 1 GB stored and 10 GB
 * downloaded a month; past that Vercel blocks the store for 30 days rather than
 * charging (https://vercel.com/docs/vercel-blob/usage-and-pricing). The limits
 * below keep one pilot's portfolio near 12 MB so about 80 pilots fit, and new
 * uploads stop at PORTFOLIO_STORE_LIMIT_MB (default 900) to leave headroom.
 */

export const MAX_PHOTOS = 10;
export const MAX_VIDEOS = 1;
export const MAX_VIDEO_SECONDS = 30;

/** Long edge of the full-size photo, and of grid thumbnails and video posters. */
export const PHOTO_LONG_EDGE = 1600;
export const THUMB_LONG_EDGE = 640;
/** Video is re-recorded at up to 720p with the watermark drawn on every frame. */
export const VIDEO_LONG_EDGE = 1280;
export const VIDEO_BITS_PER_SECOND = 2_500_000;

/** Upper bounds the server accepts per file (the browser output is well under these). */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_THUMB_BYTES = 400 * 1024;
export const MAX_VIDEO_BYTES = 16 * 1024 * 1024;
/** Biggest original a pilot can pick: the browser shrinks it before upload. */
export const MAX_SOURCE_PHOTO_BYTES = 40 * 1024 * 1024;
export const MAX_SOURCE_VIDEO_BYTES = 500 * 1024 * 1024;

export const CAPTION_MAX = 120;

export const WATERMARK_TEXT = "hireadrone.co";

export function storeLimitBytes(): number {
  const mb = Number(process.env.PORTFOLIO_STORE_LIMIT_MB);
  return (Number.isFinite(mb) && mb > 0 ? mb : 900) * 1024 * 1024;
}
