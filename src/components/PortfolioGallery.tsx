"use client";

import { useCallback, useEffect, useState } from "react";
import { getService } from "@/config/services";

export interface GalleryItem {
  id: string;
  kind: "photo" | "video";
  url: string;
  thumb_url: string;
  width: number | null;
  height: number | null;
  duration_s: number | null;
  caption: string | null;
  service_slug: string | null;
}

function label(item: GalleryItem): string {
  const service = item.service_slug ? getService(item.service_slug)?.shortName : null;
  return [item.caption, service].filter(Boolean).join(" · ") || (item.kind === "video" ? "Showreel" : "Past job");
}

/**
 * A pilot's photos and video. Thumbnails load first; the full photo or the
 * video only loads when a visitor opens it, to keep downloads (and the free
 * storage allowance) small. Everything already carries the watermark.
 */
export default function PortfolioGallery({ items, businessName }: { items: GalleryItem[]; businessName: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const step = useCallback(
    (delta: number) => setOpen((i) => (i === null ? null : (i + delta + items.length) % items.length)),
    [items.length],
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, close, step]);

  if (items.length === 0) return null;
  const current = open === null ? null : items[open];

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((item, index) => (
          <li key={item.id} className={item.kind === "video" ? "col-span-2 sm:col-span-2" : ""}>
            <button
              type="button"
              onClick={() => setOpen(index)}
              className="group relative block aspect-video w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-900 text-left"
              aria-label={`Open ${item.kind}: ${label(item)}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.thumb_url}
                alt={label(item)}
                loading="lazy"
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
              />
              {item.kind === "video" && (
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full border border-white/40 bg-slate-950/70 text-xl text-white">
                    ▶
                  </span>
                </span>
              )}
              <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-slate-950/90 to-transparent px-3 pb-2 pt-6 text-sm text-slate-100">
                {label(item)}
                {item.kind === "video" && item.duration_s ? ` · ${Math.round(item.duration_s)}s` : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {current && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${businessName}: ${label(current)}`}
          className="fixed inset-0 z-[80] flex flex-col bg-slate-950/95 p-3 sm:p-6"
          onClick={close}
        >
          <div className="flex items-center justify-between gap-3 text-sm text-slate-300">
            <p className="min-w-0 truncate">
              <span className="readout text-xs text-slate-500">
                {(open ?? 0) + 1} / {items.length}
              </span>{" "}
              {label(current)}
            </p>
            <button type="button" className="tap shrink-0 px-3 text-base text-white" onClick={close} aria-label="Close">
              ✕
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center py-3" onClick={(e) => e.stopPropagation()}>
            {current.kind === "video" ? (
              <video
                key={current.id}
                src={current.url}
                poster={current.thumb_url}
                controls
                autoPlay
                playsInline
                preload="none"
                controlsList="nodownload noremoteplayback"
                disablePictureInPicture
                onContextMenu={(e) => e.preventDefault()}
                className="max-h-full max-w-full rounded-lg"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={current.id}
                src={current.url}
                alt={label(current)}
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="max-h-full max-w-full rounded-lg object-contain"
              />
            )}
          </div>
          {items.length > 1 && (
            <div className="flex justify-center gap-3" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="btn-secondary !px-5" onClick={() => step(-1)} aria-label="Previous">
                ← Previous
              </button>
              <button type="button" className="btn-secondary !px-5" onClick={() => step(1)} aria-label="Next">
                Next →
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
