"use client";

import { useState } from "react";

export interface PackOption {
  id: string;
  credits: number;
  price: string;
}

interface BuyCreditsProps {
  token?: string;
  code?: string;
  packs: PackOption[];
  stripeReady: boolean;
  /** Pro Verified offer, when the pilot is not Pro yet. */
  pro?: { price: string; credits: number } | null;
  /** Pilot already has Pro: show "Manage Pro" instead. */
  isPro?: boolean;
}

export default function BuyCredits({ token, code, packs, stripeReady, pro, isPro }: BuyCreditsProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function go(payload: Record<string, unknown>, key: string) {
    setBusy(key);
    setError(null);
    try {
      const response = await fetch("/api/credits/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, code, ...payload }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; url?: string; error?: string } | null;
      if (!response.ok || !data?.url) {
        setError(data?.error ?? "Could not start the payment. Try again.");
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("We could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  if (!stripeReady) {
    return (
      <p className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300">
        Card payments are being switched on. Reply to any job alert email to buy credits in the
        meantime.
      </p>
    );
  }

  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-3">
        {packs.map((pack, index) => (
          <button
            key={pack.id}
            type="button"
            disabled={busy !== null}
            onClick={() => go({ kind: "pack", pack: pack.id }, pack.id)}
            className={`rounded-xl border p-3 text-left transition-colors hover:border-brand-400 ${
              index === 1 ? "border-brand-500/60 bg-brand-500/10" : "border-slate-700 bg-slate-900"
            }`}
          >
            <span className="block text-lg font-bold text-white">{pack.credits} credits</span>
            <span className="block text-sm text-slate-300">{busy === pack.id ? "Opening..." : pack.price}</span>
            {index === 1 && <span className="mt-1 block text-[11px] font-semibold text-brand-300">Most popular</span>}
          </button>
        ))}
      </div>
      {pro && !isPro && (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => go({ kind: "pro" }, "pro")}
          className="mt-3 w-full rounded-xl border border-amber-400/50 bg-amber-400/10 p-3 text-left hover:border-amber-300"
        >
          <span className="block text-sm font-bold text-amber-200">
            ★ Pro Verified · {pro.price}/month {busy === "pro" ? "· Opening..." : ""}
          </span>
          <span className="block text-xs text-amber-100/80">
            {pro.credits} credits every month, your alerts go out first, and top placement in listings.
          </span>
        </button>
      )}
      {isPro && (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => go({ kind: "portal" }, "portal")}
          className="mt-3 text-sm text-brand-300 underline"
        >
          {busy === "portal" ? "Opening..." : "Manage my Pro subscription"}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {error}
        </p>
      )}
      <p className="mt-2 text-xs text-slate-500">Secure card payment by Stripe. Credits never expire.</p>
    </div>
  );
}
