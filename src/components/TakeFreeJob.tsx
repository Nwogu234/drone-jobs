"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Button for a pilot to take a job offered free for credits. */
export default function TakeFreeJob({ code, credits }: { code: string; credits: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function take() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/lead/free-job", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "That did not go through. Try again.");
        router.refresh();
        return;
      }
      router.refresh();
    } catch {
      setError("We could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <button type="button" onClick={take} disabled={busy} className="btn !bg-emerald-500 !px-5 !py-2.5 text-slate-950">
        {busy ? "Taking it…" : `Take this job for ${credits} credits`}
      </button>
      {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
    </div>
  );
}
