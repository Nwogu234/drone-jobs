"use client";

import { useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import {
  CAPTION_MAX,
  MAX_PHOTOS,
  MAX_SOURCE_PHOTO_BYTES,
  MAX_SOURCE_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  MAX_VIDEOS,
} from "@/config/portfolio";
import { SERVICE_LIST, getService } from "@/config/services";
import { WatermarkError, videoRecordingFormat, watermarkPhoto, watermarkVideo } from "@/lib/watermark";

export interface DeskMediaItem {
  id: string;
  kind: "photo" | "video";
  url: string;
  thumb_url: string;
  caption: string | null;
  service_slug: string | null;
  duration_s: number | null;
  hidden: boolean;
}

interface Props {
  token: string;
  pilotId: string;
  businessName: string;
  initialItems: DeskMediaItem[];
  /** Pilot shows on the public roster (licence checked). */
  isListed: boolean;
  /** Uploads switched on (blob store connected and table created). */
  enabled: boolean;
}

type Status = { tone: "info" | "ok" | "error"; text: string } | null;

async function postJson(body: Record<string, unknown>) {
  const res = await fetch("/api/pilot/portfolio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; item?: DeskMediaItem & { hidden_at?: string | null } };
  if (!res.ok || !data.ok) throw new Error(data.error || "Not saved. Try again.");
  return data;
}

function uploadError(error: unknown): string {
  if (error instanceof WatermarkError) return error.message;
  const text = error instanceof Error ? error.message : "";
  // The upload library wraps our server's refusal message.
  const match = text.match(/Failed to\s+retrieve the client token[^:]*:?\s*(.*)$/i);
  if (match?.[1]) return match[1];
  if (/expired|slots|paused|suspended|already have|not set up|Too many/i.test(text)) return text.replace(/^Vercel Blob:\s*/i, "");
  return "Upload failed. Check your connection and try again.";
}

export default function PortfolioManager({ token, pilotId, businessName, initialItems, isListed, enabled }: Props) {
  const [items, setItems] = useState<DeskMediaItem[]>(initialItems);
  const [ownsWork, setOwnsWork] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [service, setService] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const [canVideo, setCanVideo] = useState(true);
  useEffect(() => setCanVideo(videoRecordingFormat() !== null), []);

  const photos = items.filter((i) => i.kind === "photo").length;
  const videos = items.filter((i) => i.kind === "video").length;
  const photosLeft = Math.max(0, MAX_PHOTOS - photos);
  const videosLeft = Math.max(0, MAX_VIDEOS - videos);

  async function addOne(file: File, kind: "photo" | "video", label: string) {
    setStatus({ tone: "info", text: `${label}: adding the watermark…` });
    const marked =
      kind === "photo"
        ? await watermarkPhoto(file, businessName)
        : await watermarkVideo(file, businessName, (f) =>
            setStatus({ tone: "info", text: `${label}: adding the watermark… ${Math.round(f * 100)}%. Keep this page open.` }),
          );
    setStatus({ tone: "info", text: `${label}: uploading…` });
    const folder = `portfolio/${pilotId}/`;
    const main = await upload(`${folder}${kind}.${marked.extension}`, marked.main, {
      access: "public",
      handleUploadUrl: "/api/pilot/portfolio/upload",
      clientPayload: JSON.stringify({ token, part: kind }),
      contentType: marked.contentType,
      onUploadProgress: ({ percentage }) =>
        setStatus({ tone: "info", text: `${label}: uploading… ${Math.round(percentage)}%` }),
    });
    const thumb = await upload(`${folder}${kind}-thumb.jpg`, marked.thumb, {
      access: "public",
      handleUploadUrl: "/api/pilot/portfolio/upload",
      clientPayload: JSON.stringify({ token, part: "thumb" }),
      contentType: "image/jpeg",
    });
    const saved = await postJson({
      token,
      action: "add",
      kind,
      url: main.url,
      thumbUrl: thumb.url,
      width: marked.width,
      height: marked.height,
      duration: marked.duration,
      service: service || undefined,
      ownsWork: true,
    });
    if (saved.item) {
      const item = saved.item;
      setItems((list) => [{ ...item, hidden: Boolean(item.hidden_at) }, ...list]);
    }
  }

  async function onFiles(files: FileList | null, kind: "photo" | "video") {
    if (!files || files.length === 0) return;
    const left = kind === "photo" ? photosLeft : videosLeft;
    const chosen = Array.from(files).slice(0, left);
    const skipped = files.length - chosen.length;
    setBusy(true);
    let added = 0;
    let lastError = "";
    for (let i = 0; i < chosen.length; i++) {
      const file = chosen[i];
      const label = chosen.length > 1 ? `Photo ${i + 1} of ${chosen.length}` : kind === "video" ? "Video" : "Photo";
      const tooBig = kind === "photo" ? file.size > MAX_SOURCE_PHOTO_BYTES : file.size > MAX_SOURCE_VIDEO_BYTES;
      const wrongType = kind === "photo" ? !file.type.startsWith("image/") && file.type !== "" : !file.type.startsWith("video/") && file.type !== "";
      if (wrongType) {
        lastError = `${file.name} is not a ${kind}.`;
        continue;
      }
      if (tooBig) {
        lastError = `${file.name} is too large. Pick a ${kind === "photo" ? "photo under 40 MB" : "video under 500 MB"}.`;
        continue;
      }
      try {
        await addOne(file, kind, label);
        added++;
      } catch (error) {
        lastError = uploadError(error);
        if (/expired|paused|suspended|not set up|already have|slots/i.test(lastError)) break;
      }
    }
    setBusy(false);
    if (photoInput.current) photoInput.current.value = "";
    if (videoInput.current) videoInput.current.value = "";
    if (lastError) {
      setStatus({ tone: "error", text: added > 0 ? `${added} added. ${lastError}` : lastError });
    } else {
      const extra = skipped > 0 ? ` ${skipped} not added: your ${kind} slots are full.` : "";
      setStatus({
        tone: "ok",
        text: `${added === 1 ? (kind === "video" ? "Video" : "Photo") : `${added} photos`} added with your watermark.${extra}`,
      });
    }
  }

  async function remove(item: DeskMediaItem) {
    if (!window.confirm(`Delete this ${item.kind}? It is removed from your profile straight away.`)) return;
    setBusy(true);
    try {
      await postJson({ token, action: "delete", id: item.id });
      setItems((list) => list.filter((i) => i.id !== item.id));
      setStatus({ tone: "ok", text: `${item.kind === "video" ? "Video" : "Photo"} deleted.` });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "Not deleted. Try again." });
    } finally {
      setBusy(false);
    }
  }

  async function saveDetails(item: DeskMediaItem, caption: string, serviceSlug: string) {
    try {
      await postJson({ token, action: "caption", id: item.id, caption, service: serviceSlug || undefined });
      setItems((list) =>
        list.map((i) => (i.id === item.id ? { ...i, caption: caption.trim() || null, service_slug: serviceSlug || null } : i)),
      );
      setStatus({ tone: "ok", text: "Saved." });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "Not saved. Try again." });
    }
  }


  return (
    <section id="portfolio" data-guide="desk-portfolio" aria-labelledby="portfolio-title" className="card scroll-mt-24 overflow-hidden">
      <div className="panel-head">
        <span id="portfolio-title" className="!text-amber-300">
          Your work
        </span>
        <span className="text-slate-500">
          {photos} of {MAX_PHOTOS} photos · {videos} of {MAX_VIDEOS} video
        </span>
      </div>
      <div className="p-5">
        <p className="text-sm leading-relaxed text-slate-300">
          Show clients your best jobs. Every photo and video gets your name and hireadrone.co burned in
          before it leaves your device, so nobody can reuse your work without the credit. Location
          details hidden in your files are removed.
        </p>
        {!isListed && (
          <p className="mt-2 text-sm text-amber-200">
            Your work shows on your public profile once your licence is checked and your listing is live.
          </p>
        )}

        {!enabled ? (
          <p className="mt-4 rounded-lg border border-slate-700 bg-slate-950/50 px-4 py-3 text-sm text-slate-300">
            Uploads open shortly. Check back in a day or two.
          </p>
        ) : (
          <>
            <label className="mt-4 flex min-h-[44px] cursor-pointer items-start gap-3 text-sm text-slate-200">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0 accent-amber-400"
                checked={ownsWork}
                onChange={(e) => setOwnsWork(e.target.checked)}
              />
              <span>
                This is my own work and I have the client&apos;s permission to show it. No faces, number
                plates or private property shown without consent.
              </span>
            </label>

            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
              <label className="block text-sm">
                <span className="readout-label">Job type (optional)</span>
                <select className="input mt-1" value={service} onChange={(e) => setService(e.target.value)} disabled={busy}>
                  <option value="">Not set</option>
                  {SERVICE_LIST.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.shortName}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="btn-primary"
                disabled={!ownsWork || busy || photosLeft === 0}
                onClick={() => photoInput.current?.click()}
              >
                {photosLeft === 0 ? "Photo slots full" : "Add photos"}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={!ownsWork || busy || videosLeft === 0 || !canVideo}
                onClick={() => videoInput.current?.click()}
              >
                {videosLeft === 0 ? "Video added" : "Add a video"}
              </button>
            </div>
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              multiple
              hidden
              onChange={(e) => onFiles(e.target.files, "photo")}
            />
            <input
              ref={videoInput}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/*"
              hidden
              onChange={(e) => onFiles(e.target.files, "video")}
            />
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Up to {MAX_PHOTOS} photos and {MAX_VIDEOS} video of up to {MAX_VIDEO_SECONDS} seconds (longer
              videos keep the first {MAX_VIDEO_SECONDS} seconds, so trim yours first to pick the best part).
              Videos are shown without sound and take as long as the clip to prepare.
              {!canVideo && " This browser cannot prepare videos: use Chrome or Safari."}
            </p>
            {status && (
              <p
                role="status"
                aria-live="polite"
                className={`mt-3 text-sm ${
                  status.tone === "error" ? "text-red-300" : status.tone === "ok" ? "text-emerald-300" : "text-slate-200"
                }`}
              >
                {status.text}
              </p>
            )}
          </>
        )}

        {items.length > 0 && (
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <MediaCard key={item.id} item={item} busy={busy} onDelete={() => remove(item)} onSave={saveDetails} />
            ))}
          </ul>
        )}

        {isListed && items.some((i) => !i.hidden) && (
          <a href={`/pilots/${pilotId}`} target="_blank" rel="noopener" className="tap mt-4 inline-block text-sm font-medium text-amber-300 hover:text-amber-200">
            See your public profile <span aria-hidden="true">→</span>
          </a>
        )}
      </div>
    </section>
  );
}

function MediaCard({
  item,
  busy,
  onDelete,
  onSave,
}: {
  item: DeskMediaItem;
  busy: boolean;
  onDelete: () => void;
  onSave: (item: DeskMediaItem, caption: string, service: string) => Promise<void>;
}) {
  const [caption, setCaption] = useState(item.caption ?? "");
  const [service, setService] = useState(item.service_slug ?? "");
  const changed = caption.trim() !== (item.caption ?? "") || service !== (item.service_slug ?? "");
  return (
    <li className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/50">
      <div className="relative aspect-video bg-slate-900">
        {item.kind === "video" ? (
          <video src={item.url} poster={item.thumb_url} controls preload="none" playsInline className="h-full w-full object-contain" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.thumb_url} alt={item.caption ?? "Portfolio photo"} loading="lazy" className="h-full w-full object-cover" />
        )}
        {item.hidden && (
          <span className="badge absolute left-2 top-2 border-red-500/40 bg-slate-950/80 text-red-200">Hidden by Hire a Drone</span>
        )}
      </div>
      <div className="space-y-2 p-3">
        <input
          className="input"
          value={caption}
          maxLength={CAPTION_MAX}
          placeholder="Caption, e.g. Roof survey, Stellenbosch"
          aria-label="Caption"
          onChange={(e) => setCaption(e.target.value)}
        />
        <select className="input" value={service} aria-label="Job type" onChange={(e) => setService(e.target.value)}>
          <option value="">Job type: not set</option>
          {SERVICE_LIST.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.shortName}
            </option>
          ))}
        </select>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            className="btn-secondary !min-h-[44px] !px-4 !py-2"
            disabled={!changed || busy}
            onClick={() => onSave(item, caption, service)}
          >
            Save
          </button>
          <button
            type="button"
            className="tap text-sm font-medium text-red-300 hover:text-red-200"
            disabled={busy}
            onClick={onDelete}
          >
            Delete
          </button>
        </div>
        {item.service_slug && !changed && (
          <p className="text-xs text-slate-500">{getService(item.service_slug)?.shortName}</p>
        )}
      </div>
    </li>
  );
}
