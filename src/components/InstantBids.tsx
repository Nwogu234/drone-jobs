"use client";

import { useEffect, useState } from "react";
import type { PublicBid } from "@/lib/types";

interface InstantBidsProps {
  bids: PublicBid[];
  /** Wait for the dispatch log to finish before the quotes land. */
  delayMs?: number;
}

const STAGGER_MS = 450;

/**
 * Quotes pilots placed automatically the moment the brief was sent. They land
 * one by one after the dispatch log, like replies coming in over the radio.
 */
export default function InstantBids({ bids, delayMs = 0 }: InstantBidsProps) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(bids.length);
      return;
    }
    const timers = bids.map((_, index) =>
      window.setTimeout(() => setShown(index + 1), delayMs + STAGGER_MS * index),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [bids, delayMs]);

  if (shown === 0) return null;

  return (
    <section className="mt-6" aria-live="polite">
      <p className="readout-label !text-amber-300">Quotes in · {bids.length}</p>
      <ul className="mt-3 space-y-3">
        {bids.slice(0, shown).map((bid) => (
          <li
            key={`${bid.pilotName}-${bid.city}`}
            className="dj-rise rounded-xl border border-slate-800 bg-slate-950/60 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
              <div className="min-w-0">
                <p className="font-semibold text-white">
                  {bid.pilotName}
                  {bid.isPro && <span className="ml-2 text-xs text-amber-300">★ Pro</span>}
                </p>
                <p className="text-xs text-slate-400">
                  {bid.city}
                  {bid.distanceKm !== null ? (bid.distanceKm < 1 ? " · Under 1 km away" : ` · ${bid.distanceKm} km away`) : ""} · {bid.certification}
                  {bid.insured ? " · Insured" : ""}
                </p>
              </div>
              <p className="readout text-lg font-bold normal-case text-amber-300">{bid.price}</p>
            </div>
            {bid.message && (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">
                “{bid.message}”
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-slate-500">
        Each pilot has your brief and contact details and will be in touch. Each quote is also on its
        way to your inbox, and replying to it goes straight to that pilot. Prices are a starting point
        until the pilot has confirmed the site.
      </p>
    </section>
  );
}
