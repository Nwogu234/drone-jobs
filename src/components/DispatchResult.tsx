"use client";

import { useEffect, useState } from "react";

interface DispatchResultProps {
  /** Lines of the dispatch log, in the order they happen. */
  lines: string[];
  /** How many pilots were notified (0 to 5 dots on the scope). */
  pilots: number;
}

const STEP_MS = 850;

/** Dots placed around the scope, one per notified pilot. */
const BLIPS = [
  { x: 68, y: 34 },
  { x: 30, y: 58 },
  { x: 74, y: 70 },
  { x: 40, y: 26 },
  { x: 52, y: 80 },
];

/**
 * The moment after sending: a scope sweeps, the log lines land one by one and
 * a dot appears for each pilot who was notified.
 */
export default function DispatchResult({ lines, pilots }: DispatchResultProps) {
  const [shown, setShown] = useState(1);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(lines.length);
      return;
    }
    const timers = lines.slice(1).map((_, index) =>
      window.setTimeout(() => setShown(index + 2), STEP_MS * (index + 1)),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [lines]);

  const blips = BLIPS.slice(0, Math.max(0, Math.min(pilots, BLIPS.length)));
  const pilotsVisible = shown >= 2;

  return (
    <div className="flex items-start gap-4">
      <svg viewBox="0 0 100 100" className="h-20 w-20 shrink-0 sm:h-24 sm:w-24" aria-hidden="true">
        <circle cx="50" cy="50" r="48" fill="rgba(8,145,178,0.10)" stroke="rgba(34,211,238,0.5)" strokeWidth="1" />
        <circle cx="50" cy="50" r="32" fill="none" stroke="rgba(34,211,238,0.25)" strokeWidth="1" />
        <circle cx="50" cy="50" r="16" fill="none" stroke="rgba(34,211,238,0.25)" strokeWidth="1" />
        <path d="M50 2V98M2 50H98" stroke="rgba(34,211,238,0.18)" strokeWidth="1" />
        <g className="dj-sweep">
          <path d="M50 50L50 2A48 48 0 0 1 91.6 26Z" fill="rgba(34,211,238,0.18)" />
          <path d="M50 50L50 2" stroke="#22d3ee" strokeWidth="1.5" />
        </g>
        {pilotsVisible &&
          blips.map((b) => (
            <g key={`${b.x}-${b.y}`} className="dj-rise">
              <circle cx={b.x} cy={b.y} r="7" fill="none" stroke="#fbbf24" strokeWidth="1" className="dj-ping" />
              <circle cx={b.x} cy={b.y} r="3" fill="#fbbf24" />
            </g>
          ))}
        <circle cx="50" cy="50" r="4" fill="#22d3ee" />
        <circle cx="50" cy="50" r="1.5" fill="#020617" />
      </svg>
      <ol className="min-w-0 flex-1 space-y-2" aria-live="polite">
        {lines.slice(0, shown).map((line, index) => (
          <li key={line} className="dj-rise flex items-start gap-2.5 text-sm leading-relaxed">
            <span
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                index === 0 ? "bg-emerald-500/20 text-emerald-300" : "bg-brand-500/15 text-brand-300"
              }`}
              aria-hidden="true"
            >
              ✓
            </span>
            <span className={index === 0 ? "text-base font-semibold text-white" : "text-slate-300"}>
              {line}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
