/**
 * Watermarking in the pilot's browser. The original photo or video never
 * leaves their device: only the copy with the watermark burned in is uploaded.
 *
 * The watermark has two parts:
 *   - a faint diagonal "hireadrone.co" repeated across the whole frame, so it
 *     cannot be cropped off;
 *   - a clear credit in the bottom corner: "© {business} · hireadrone.co".
 */

import {
  MAX_VIDEO_SECONDS,
  PHOTO_LONG_EDGE,
  THUMB_LONG_EDGE,
  VIDEO_BITS_PER_SECOND,
  VIDEO_LONG_EDGE,
  WATERMARK_TEXT,
} from "@/config/portfolio";

export interface WatermarkedFile {
  main: Blob;
  thumb: Blob;
  width: number;
  height: number;
  /** Seconds, for videos. */
  duration?: number;
  /** "mp4" or "webm" for videos, "jpg" for photos. */
  extension: string;
  contentType: string;
}

export class WatermarkError extends Error {}

function fit(width: number, height: number, longEdge: number): { width: number; height: number } {
  const scale = Math.min(1, longEdge / Math.max(width, height));
  // Even sizes: some video encoders refuse odd widths or heights.
  return {
    width: Math.max(2, Math.round((width * scale) / 2) * 2),
    height: Math.max(2, Math.round((height * scale) / 2) * 2),
  };
}

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new WatermarkError("This browser cannot edit images. Try another browser.");
  return ctx;
}

/** A transparent layer with the watermark, drawn once and laid over every frame. */
export function watermarkLayer(width: number, height: number, businessName: string): HTMLCanvasElement {
  const layer = canvasOf(width, height);
  const ctx = context(layer);
  const shortEdge = Math.min(width, height);
  const font = '600 {size}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

  // 1. Faint diagonal repeat across the whole frame.
  const tileSize = Math.max(14, Math.round(shortEdge / 16));
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-Math.PI / 7);
  ctx.font = font.replace("{size}", String(tileSize));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const stepX = ctx.measureText(WATERMARK_TEXT).width + tileSize * 3;
  const stepY = tileSize * 4.5;
  const reach = Math.hypot(width, height) / 2 + stepX;
  let row = 0;
  for (let y = -reach; y <= reach; y += stepY, row++) {
    const offset = row % 2 ? stepX / 2 : 0;
    for (let x = -reach - offset; x <= reach; x += stepX) {
      ctx.lineWidth = Math.max(1, tileSize / 14);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.10)";
      ctx.strokeText(WATERMARK_TEXT, x, y);
      ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
      ctx.fillText(WATERMARK_TEXT, x, y);
    }
  }
  ctx.restore();

  // 2. Credit in the bottom right corner.
  const badgeSize = Math.max(12, Math.round(shortEdge / 30));
  const name = businessName.trim().slice(0, 48);
  const label = name ? `© ${name} · ${WATERMARK_TEXT}` : `© ${WATERMARK_TEXT}`;
  ctx.font = font.replace("{size}", String(badgeSize));
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const pad = Math.round(badgeSize * 0.6);
  const margin = Math.round(badgeSize * 0.9);
  const maxText = width - margin * 2 - pad * 2;
  let text = label;
  while (ctx.measureText(text).width > maxText && text.length > 8) text = `${text.slice(0, -2)}…`;
  const textWidth = ctx.measureText(text).width;
  const boxW = textWidth + pad * 2;
  const boxH = badgeSize + pad * 1.4;
  const boxX = width - margin - boxW;
  const boxY = height - margin - boxH;
  ctx.fillStyle = "rgba(2, 6, 23, 0.62)";
  const radius = Math.round(boxH / 4);
  ctx.beginPath();
  ctx.moveTo(boxX + radius, boxY);
  ctx.arcTo(boxX + boxW, boxY, boxX + boxW, boxY + boxH, radius);
  ctx.arcTo(boxX + boxW, boxY + boxH, boxX, boxY + boxH, radius);
  ctx.arcTo(boxX, boxY + boxH, boxX, boxY, radius);
  ctx.arcTo(boxX, boxY, boxX + boxW, boxY, radius);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
  ctx.fillText(text, boxX + pad, boxY + boxH / 2);
  return layer;
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new WatermarkError("Could not save the image. Try again."))),
      "image/jpeg",
      quality,
    );
  });
}

async function thumbnailOf(source: HTMLCanvasElement): Promise<Blob> {
  const size = fit(source.width, source.height, THUMB_LONG_EDGE);
  const thumb = canvasOf(size.width, size.height);
  const ctx = context(thumb);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, size.width, size.height);
  return toJpeg(thumb, 0.8);
}

async function decodeImage(file: File): Promise<{ image: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      // Applies the phone's rotation flag so portrait photos stay upright.
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { image: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // Fall through to the <img> route (older Safari).
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { image: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new WatermarkError(
      "This photo could not be opened. Use a JPEG or PNG (on iPhone, Settings > Camera > Formats > Most Compatible).",
    );
  }
}

/** Shrinks a photo to web size and burns in the watermark. Location data in the original is dropped. */
export async function watermarkPhoto(file: File, businessName: string): Promise<WatermarkedFile> {
  const decoded = await decodeImage(file);
  try {
    const size = fit(decoded.width, decoded.height, PHOTO_LONG_EDGE);
    const canvas = canvasOf(size.width, size.height);
    const ctx = context(canvas);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(decoded.image, 0, 0, size.width, size.height);
    ctx.drawImage(watermarkLayer(size.width, size.height, businessName), 0, 0);
    const [main, thumb] = await Promise.all([toJpeg(canvas, 0.85), thumbnailOf(canvas)]);
    return { main, thumb, width: size.width, height: size.height, extension: "jpg", contentType: "image/jpeg" };
  } finally {
    decoded.close();
  }
}

/** The video format this browser can record, preferring MP4 because every phone plays it. */
export function videoRecordingFormat(): { mimeType: string; contentType: string; extension: string } | null {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return null;
  if (typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  const options = [
    { mimeType: "video/mp4;codecs=avc1", contentType: "video/mp4", extension: "mp4" },
    { mimeType: "video/mp4", contentType: "video/mp4", extension: "mp4" },
    { mimeType: "video/webm;codecs=vp9", contentType: "video/webm", extension: "webm" },
    { mimeType: "video/webm;codecs=vp8", contentType: "video/webm", extension: "webm" },
    { mimeType: "video/webm", contentType: "video/webm", extension: "webm" },
  ];
  return options.find((o) => MediaRecorder.isTypeSupported(o.mimeType)) ?? null;
}

/**
 * Plays the video once into a canvas with the watermark on top and records the
 * canvas. Takes as long as the clip (up to MAX_VIDEO_SECONDS). Sound is not kept.
 */
export async function watermarkVideo(
  file: File,
  businessName: string,
  onProgress?: (fraction: number) => void,
): Promise<WatermarkedFile> {
  const format = videoRecordingFormat();
  if (!format) {
    throw new WatermarkError("This browser cannot watermark video. Use Chrome or Safari on a recent phone or computer.");
  }
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () =>
        reject(new WatermarkError("This video could not be opened. Use an MP4 or MOV from your phone or drone app."));
    });
    if (!video.videoWidth || !video.videoHeight) throw new WatermarkError("This video could not be opened.");
    const length = Math.min(Number.isFinite(video.duration) ? video.duration : MAX_VIDEO_SECONDS, MAX_VIDEO_SECONDS);
    const size = fit(video.videoWidth, video.videoHeight, VIDEO_LONG_EDGE);
    const canvas = canvasOf(size.width, size.height);
    const ctx = context(canvas);
    const layer = watermarkLayer(size.width, size.height, businessName);
    const draw = () => {
      ctx.drawImage(video, 0, 0, size.width, size.height);
      ctx.drawImage(layer, 0, 0);
    };

    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, {
      mimeType: format.mimeType,
      videoBitsPerSecond: VIDEO_BITS_PER_SECOND,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    let poster: Blob | null = null;
    let posterPending = false;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.pause();
      if (recorder.state !== "inactive") recorder.stop();
    };

    const tick = () => {
      if (done) return;
      draw();
      const t = video.currentTime;
      onProgress?.(Math.min(1, t / length));
      // Poster: a frame about a second in (or the first frame of a very short clip).
      if (!poster && !posterPending && (t >= Math.min(1, length / 3) || video.ended)) {
        posterPending = true;
        thumbnailOf(canvas)
          .then((b) => (poster = b))
          .catch(() => undefined);
      }
      if (t >= length || video.ended) {
        finish();
        return;
      }
      schedule();
    };
    const schedule = () => {
      const withFrames = video as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
      };
      if (typeof withFrames.requestVideoFrameCallback === "function") withFrames.requestVideoFrameCallback(tick);
      else requestAnimationFrame(tick);
    };

    video.onended = () => {
      draw();
      finish();
    };
    // Browsers stop drawing frames in a hidden tab, which would leave gaps in the video.
    let leftPage = false;
    const onHide = () => {
      if (document.hidden) {
        leftPage = true;
        finish();
      }
    };
    document.addEventListener("visibilitychange", onHide);
    draw();
    recorder.start(1000);
    schedule();
    try {
      await video.play();
    } catch {
      finish();
      throw new WatermarkError("The video would not play in this browser. Try another browser.");
    }
    // Safety net in case the frame callbacks stop (for example, the tab was hidden).
    const guard = window.setTimeout(finish, (length + 15) * 1000);
    await stopped;
    window.clearTimeout(guard);
    document.removeEventListener("visibilitychange", onHide);
    stream.getTracks().forEach((track) => track.stop());
    if (leftPage) throw new WatermarkError("Stopped because the page was left. Keep this page open until the video is ready.");

    const main = new Blob(chunks, { type: format.contentType });
    if (main.size === 0) throw new WatermarkError("The video came out empty. Keep this page open while it records.");
    if (!poster) poster = await thumbnailOf(canvas);
    onProgress?.(1);
    return {
      main,
      thumb: poster,
      width: size.width,
      height: size.height,
      duration: Math.min(video.currentTime || length, length),
      extension: format.extension,
      contentType: format.contentType,
    };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
