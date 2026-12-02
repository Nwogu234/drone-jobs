"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * A short guided tour for first-time visitors.
 *
 * Each step points at one part of the page (found by a CSS selector, usually a
 * `data-guide` attribute), dims the rest and explains it in a sentence or two.
 * Steps whose target is hidden at the current screen size are skipped, so one
 * tour works on phones and desktops.
 *
 * The tour never starts by itself. First-time visitors get a small offer card
 * ("New here? Show me around"), shown once per browser. A `TourButton` on the
 * page starts it again at any time.
 */

export interface TourStep {
  /** CSS selector of the element to point at, e.g. `[data-guide="quote"]`. */
  target: string;
  title: string;
  body: string;
}

interface SiteTourProps {
  /** Stable name, used to remember that this visitor has seen the offer. */
  id: string;
  steps: TourStep[];
  /** Cyan for the client's side of the site, amber for pilots. */
  tone?: "cyan" | "amber";
  /** Offer card shown once to first-time visitors. Leave out to never offer it. */
  offer?: { title: string; body: string };
}

const START_EVENT = "dj-tour:start";
const STORAGE_PREFIX = "dj-tour-seen:";

function hasSeen(id: string): boolean {
  try {
    return window.localStorage.getItem(STORAGE_PREFIX + id) === "1";
  } catch {
    return false;
  }
}

function markSeen(id: string) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + id, "1");
  } catch {
    // Private windows can refuse storage. The offer may then show again, which is harmless.
  }
}

function visibleElement(selector: string): HTMLElement | null {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
  return (
    nodes.find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility !== "hidden";
    }) ?? null
  );
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Starts the tour with this id, from anywhere on the page. */
export function startTour(id: string) {
  window.dispatchEvent(new CustomEvent(START_EVENT, { detail: id }));
}

/** A quiet text button that starts a tour. */
export function TourButton({
  id,
  children,
  className = "",
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => startTour(id)}
      className={`inline-flex min-h-[44px] items-center gap-2 text-sm font-medium underline decoration-dotted underline-offset-4 hover:text-white sm:min-h-0 ${className}`}
    >
      <span
        aria-hidden="true"
        className="flex h-5 w-5 items-center justify-center rounded-full border border-current text-[11px] font-bold no-underline"
      >
        ?
      </span>
      {children}
    </button>
  );
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 8;
const CARD_W = 340;
const GAP = 14;

export default function SiteTour({ id, steps, tone = "cyan", offer }: SiteTourProps) {
  const [offerOpen, setOfferOpen] = useState(false);
  // The steps whose targets are on screen at the moment the tour starts.
  const [active, setActive] = useState<TourStep[] | null>(null);
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [cardPos, setCardPos] = useState<React.CSSProperties>({});
  const cardRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const bodyId = useId();

  const accent =
    tone === "amber"
      ? { ring: "border-amber-300", text: "text-amber-300", btn: "btn-amber", dot: "bg-amber-300" }
      : { ring: "border-brand-300", text: "text-brand-300", btn: "btn-primary", dot: "bg-brand-300" };

  const start = useCallback(() => {
    const found = steps.filter((step) => visibleElement(step.target));
    setOfferOpen(false);
    markSeen(id);
    if (found.length === 0) return;
    setActive(found);
    setIndex(0);
  }, [id, steps]);

  const close = useCallback(() => {
    setActive(null);
    setBox(null);
    markSeen(id);
  }, [id]);

  // Offer the tour once. On phones, wait for the first scroll so the first screen stays clean.
  useEffect(() => {
    if (!offer || hasSeen(id)) return;
    const phone = window.matchMedia("(max-width: 639px)").matches;
    let timer = 0;
    const show = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!hasSeen(id)) setOfferOpen(true);
      }, phone ? 400 : 1500);
    };
    if (!phone) {
      show();
      return () => window.clearTimeout(timer);
    }
    const onScroll = () => {
      if (window.scrollY < 120) return;
      window.removeEventListener("scroll", onScroll);
      show();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
  }, [id, offer]);

  // Start from a TourButton anywhere on the page.
  useEffect(() => {
    const onStart = (event: Event) => {
      if ((event as CustomEvent<string>).detail === id) start();
    };
    window.addEventListener(START_EVENT, onStart);
    return () => window.removeEventListener(START_EVENT, onStart);
  }, [id, start]);

  const step = active?.[index];

  // Bring the current target into view.
  useEffect(() => {
    if (!step) return;
    const el = visibleElement(step.target);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const phone = window.innerWidth < 640;
    // On phones the explanation sits at the bottom, so the target goes near the top.
    const room = phone ? window.innerHeight * 0.5 : window.innerHeight - 160;
    const top =
      rect.height > room || phone
        ? window.scrollY + rect.top - (phone ? 16 : 96)
        : window.scrollY + rect.top - (window.innerHeight - rect.height) / 2;
    window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion() ? "auto" : "smooth" });
  }, [step]);

  // Keep the highlight and the card on the target while the page scrolls or resizes.
  useLayoutEffect(() => {
    if (!step) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = visibleElement(step.target);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const next = { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
        setBox(next);

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const cardH = cardRef.current?.offsetHeight ?? 220;
        if (vw < 640) {
          setCardPos({ left: 12, right: 12, bottom: 12 });
          return;
        }
        const w = Math.min(CARD_W, vw - 24);
        const clampLeft = (x: number) => Math.min(Math.max(12, x), vw - w - 12);
        const clampTop = (y: number) => Math.min(Math.max(12, y), vh - cardH - 12);
        if (next.top + next.height + GAP + cardH < vh) {
          setCardPos({ top: next.top + next.height + GAP, left: clampLeft(next.left), width: w });
        } else if (next.top - GAP - cardH > 0) {
          setCardPos({ top: next.top - GAP - cardH, left: clampLeft(next.left), width: w });
        } else if (next.left + next.width + GAP + w < vw) {
          setCardPos({ top: clampTop(Math.max(next.top, 96)), left: next.left + next.width + GAP, width: w });
        } else if (next.left - GAP - w > 0) {
          setCardPos({ top: clampTop(Math.max(next.top, 96)), left: next.left - GAP - w, width: w });
        } else {
          setCardPos({ left: 24, bottom: 24, width: w });
        }
      });
    };
    measure();
    // Smooth scrolling moves the target for a while after the step changes.
    const settle = window.setInterval(measure, 120);
    const stopSettle = window.setTimeout(() => window.clearInterval(settle), 1200);
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(settle);
      window.clearTimeout(stopSettle);
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [step]);

  // Keyboard: Escape closes, arrows move between steps. Focus follows the card.
  useEffect(() => {
    if (!active) return;
    cardRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") setIndex((i) => Math.min(i + 1, active.length - 1));
      if (event.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, index, close]);

  if (step && active) {
    const last = index === active.length - 1;
    // Rendered on <body> so no parent's transform or overflow can clip it.
    return createPortal(
      <div className="fixed inset-0 z-[60]">
        {/* Click catcher: the page waits while the tour is open. */}
        <div className="absolute inset-0" aria-hidden="true" />
        {box && (
          <div
            aria-hidden="true"
            className={`pointer-events-none fixed rounded-2xl border-2 ${accent.ring} transition-all duration-300 motion-reduce:transition-none`}
            style={{
              top: box.top,
              left: box.left,
              width: box.width,
              height: box.height,
              boxShadow: "0 0 0 9999px rgba(2, 6, 23, 0.74)",
            }}
          />
        )}
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={bodyId}
          tabIndex={-1}
          className="fixed rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl shadow-black/70 outline-none"
          style={cardPos}
        >
          <p className={`readout text-xs ${accent.text}`}>
            Step {index + 1} of {active.length}
          </p>
          <h2 id={titleId} className="mt-1.5 text-lg font-bold text-white">
            {step.title}
          </h2>
          <p id={bodyId} className="mt-1.5 text-sm leading-relaxed text-slate-300" aria-live="polite">
            {step.body}
          </p>
          <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
            {active.map((s, i) => (
              <span
                key={s.target + s.title}
                className={`h-1.5 rounded-full transition-all ${i === index ? `w-5 ${accent.dot}` : "w-1.5 bg-slate-600"}`}
              />
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={close}
              className="min-h-[44px] text-sm text-slate-400 hover:text-white sm:min-h-0"
            >
              {last ? "Close" : "Skip tour"}
            </button>
            <div className="flex gap-2">
              {index > 0 && (
                <button type="button" onClick={() => setIndex(index - 1)} className="btn-secondary !px-4 !py-2">
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={() => (last ? close() : setIndex(index + 1))}
                className={`${accent.btn} !px-4 !py-2`}
              >
                {last ? "Got it" : "Next"}
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  if (offerOpen && offer) {
    return createPortal(
      <div
        role="region"
        aria-label="Site guide"
        className="dj-rise fixed inset-x-3 bottom-3 z-50 rounded-2xl border border-slate-700 bg-slate-900/95 p-4 shadow-2xl shadow-black/60 backdrop-blur sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-[22rem] sm:p-5"
      >
        <p className={`readout text-xs ${accent.text}`}>First time here?</p>
        <p className="mt-1 font-semibold text-white">{offer.title}</p>
        <p className="mt-1 text-sm leading-relaxed text-slate-400">{offer.body}</p>
        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={start} className={`${accent.btn} !min-h-[44px] !px-4 !py-2`}>
            Show me around
          </button>
          <button
            type="button"
            onClick={() => {
              setOfferOpen(false);
              markSeen(id);
            }}
            className="min-h-[44px] px-3 text-sm text-slate-400 hover:text-white"
          >
            No thanks
          </button>
        </div>
      </div>,
      document.body,
    );
  }

  return null;
}
