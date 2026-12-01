"use client";

import { useState } from "react";

/** Job alert emails on or off, from the pilot desk (Manus 49). */
export default function EmailAlertsToggle({ token, initialOn }: { token: string; initialOn: boolean }) {
  const [on, setOn] = useState(initialOn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/pilot/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, on: next }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not save. Try again.");
        return;
      }
      setOn(next);
    } catch {
      setError("We could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card p-5">
      <p className="readout-label">Job alert emails</p>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">
        {on ? "On. We email you each new job near you." : "Off. You will not get emails about new jobs."}
      </p>
      <button type="button" className="mt-3 text-sm text-brand-300 underline" disabled={busy} onClick={() => save(!on)}>
        {busy ? "Saving…" : on ? "Turn job emails off" : "Turn job emails back on"}
      </button>
      {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
    </div>
  );
}
