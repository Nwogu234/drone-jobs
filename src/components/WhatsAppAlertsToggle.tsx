"use client";

import { useState } from "react";

export default function WhatsAppAlertsToggle({
  token,
  initialOn,
  initialTips = false,
  phone,
  businessNumber,
}: {
  token: string;
  initialOn: boolean;
  initialTips?: boolean;
  phone: string | null;
  businessNumber: string;
}) {
  const [on, setOn] = useState(initialOn);
  const [tips, setTips] = useState(initialTips);
  const [number, setNumber] = useState(phone ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: boolean, nextTips: boolean = next && tips) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/pilot/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, on: next, tips: next && nextTips, phone: number }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not save. Try again.");
        return;
      }
      setOn(next);
      setTips(next && nextTips);
    } catch {
      setError("We could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card p-5">
      <p className="readout-label !text-emerald-300">WhatsApp job alerts</p>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">
        {on
          ? "On. Every new job near you lands on your WhatsApp with a link to quote."
          : "Get every new job near you on WhatsApp, with a link to quote in one tap."}
      </p>
      {!on && (
        <input
          className="input mt-3"
          type="tel"
          inputMode="tel"
          placeholder="WhatsApp number with country code"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          aria-label="WhatsApp number"
        />
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={on ? "btn-secondary !px-4 !py-2" : "btn !bg-emerald-500 !px-4 !py-2 text-slate-950 hover:!bg-emerald-400"}
          disabled={busy}
          onClick={() => save(!on)}
        >
          {busy ? "Saving..." : on ? "Turn off" : "Send me jobs on WhatsApp"}
        </button>
        {on && businessNumber && (
          <a
            href={`https://wa.me/${businessNumber}?text=${encodeURIComponent("Hi, please send me new drone jobs.")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-emerald-300 underline"
          >
            Save our number
          </a>
        )}
      </div>
      {on && (
        <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-slate-300">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-500"
            checked={tips}
            disabled={busy}
            onChange={(e) => save(true, e.target.checked)}
          />
          <span>Also send me tips and offers to win more jobs, at most one a week. Optional.</span>
        </label>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
