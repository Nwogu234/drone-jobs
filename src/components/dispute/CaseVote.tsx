"use client";

import { useState } from "react";

export default function CaseVote({ reference }: { reference: string }) {
  const [voted, setVoted] = useState<boolean | null>(null);
  const [opinion, setOpinion] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(payload: Record<string, unknown>): Promise<boolean> {
    setError(null);
    try {
      const res = await fetch(`/api/dispute-lab/cases/${reference}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await res.json()) as { ok: boolean; error?: string };
      if (!result.ok) setError(result.error ?? "Not saved. Try again.");
      return result.ok;
    } catch {
      setError("Not saved. Check your connection.");
      return false;
    }
  }

  return (
    <div className="card p-5">
      <p className="font-semibold text-white">Was this decision fair?</p>
      <p className="mt-1 text-sm text-slate-400">Your vote is anonymous. Votes and opinions help us improve. They never change a decision.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {[true, false].map((fair) => (
          <button
            key={String(fair)}
            type="button"
            aria-pressed={voted === fair}
            onClick={async () => {
              if (await post({ kind: "vote", fair })) setVoted(fair);
            }}
            className={`btn ${voted === fair ? (fair ? "bg-emerald-400 text-slate-950" : "bg-amber-400 text-slate-950") : "border border-slate-700 bg-slate-900 text-slate-200"}`}
          >
            {fair ? "Fair" : "Unfair"}
          </button>
        ))}
      </div>
      {voted !== null && <p className="mt-2 text-sm text-emerald-300" role="status">Vote counted. Thank you.</p>}

      {sent ? (
        <p className="mt-4 text-sm text-emerald-300" role="status">Opinion sent. It appears here once our team has checked it.</p>
      ) : (
        <div className="mt-4">
          <label htmlFor="dl-opinion" className="label">Your opinion (optional)</label>
          <textarea id="dl-opinion" className="input min-h-[90px]" maxLength={600} value={opinion} onChange={(e) => setOpinion(e.target.value)} />
          <button
            type="button"
            className="btn-secondary mt-2 w-full sm:w-auto"
            disabled={opinion.trim().length < 3}
            onClick={async () => {
              if (await post({ kind: "opinion", body: opinion })) setSent(true);
            }}
          >
            Share opinion
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
    </div>
  );
}
