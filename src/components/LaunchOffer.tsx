"use client";

import { useEffect, useState } from "react";
import { LAUNCH_OFFER_DAYS } from "@/config/credits";

interface LaunchOfferProps {
  token?: string;
  code?: string;
  /** This pilot's fixed deadline (ISO). It never resets. */
  deadline: string;
  /** One month's Pro price, formatted, e.g. "£29". */
  price: string;
  months: number;
  creditsPerMonth: number;
  stripeReady: boolean;
}

function remaining(deadline: string, now: number) {
  const ms = Math.max(0, Date.parse(deadline) - now);
  const s = Math.floor(ms / 1000);
  return { ms, d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/**
 * Founders' launch deal: a pop-up the first time a pilot sees it in a session,
 * then a card, both with a live countdown to this pilot's own deadline.
 */
export default function LaunchOffer({ token, code, deadline, price, months, creditsPerMonth, stripeReady }: LaunchOfferProps) {
  const [now, setNow] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seenKey = `launch-offer-seen:${deadline}`;

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    // Shown as a pop-up once per device; after that only the card on the page.
    try {
      if (!localStorage.getItem(seenKey)) setOpen(true);
    } catch {
      setOpen(true);
    }
    return () => clearInterval(timer);
  }, [seenKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close() {
    setOpen(false);
    try {
      localStorage.setItem(seenKey, "1");
    } catch {
      // Private mode: the pop-up may show again, which is fine.
    }
  }

  async function claim() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/credits/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, code, kind: "launch" }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; url?: string; error?: string } | null;
      if (!response.ok || !data?.url) {
        setError(data?.error ?? "That did not go through. Try again.");
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("We could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  if (now === null) return null;
  const left = remaining(deadline, now);
  if (left.ms <= 0) return null;
  const total = months * creditsPerMonth;
  const clock = (
    <div className="mt-3 flex gap-2 font-mono text-white" aria-label="Time left on this offer">
      {[
        [left.d, "days"],
        [left.h, "hrs"],
        [left.m, "min"],
        [left.s, "sec"],
      ].map(([value, label]) => (
        <span key={label as string} className="min-w-[3.25rem] rounded-lg bg-slate-950/70 px-2 py-1.5 text-center">
          <span className="block text-xl font-bold tabular-nums">{String(value).padStart(2, "0")}</span>
          <span className="block text-[10px] uppercase tracking-wider text-slate-400">{label}</span>
        </span>
      ))}
    </div>
  );
  const body = (
    <>
      <p className="readout-label !text-amber-300">Founders&apos; launch deal</p>
      <p className="mt-1 text-lg font-extrabold leading-snug text-white">
        {months} months of Pro Verified for {price}, the price of one month
      </p>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">
        Paid once, no subscription. You get the Pro badge, top placement and {creditsPerMonth} credits every month:{" "}
        <strong className="text-white">{total} credits</strong> in total. Only open for your first {LAUNCH_OFFER_DAYS} days after your
        first job alert.
      </p>
      {clock}
      <button
        type="button"
        onClick={claim}
        disabled={busy || !stripeReady}
        className="btn-primary mt-4 w-full justify-center sm:w-auto"
      >
        {busy ? "Opening checkout…" : stripeReady ? `Get ${months} months for ${price}` : "Card payments open soon"}
      </button>
      {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
    </>
  );

  return (
    <>
      <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 sm:p-5">{body}</div>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Founders' launch deal"
          onClick={close}
        >
          <div
            className="relative w-full max-w-md rounded-2xl border border-amber-400/50 bg-slate-900 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={close}
              className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full text-2xl leading-none text-slate-400 hover:text-white"
              aria-label="Close"
            >
              ×
            </button>
            {body}
          </div>
        </div>
      )}
    </>
  );
}
