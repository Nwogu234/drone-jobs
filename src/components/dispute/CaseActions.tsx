"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface Props {
  token: string;
  canAppeal: boolean;
  appealDeadline: string | null;
  canWithdraw: boolean;
  optedOut: boolean;
  showPrivacy: boolean;
}

export default function CaseActions({ token, canAppeal, appealDeadline, canWithdraw, optedOut, showPrivacy }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appealing, setAppealing] = useState(false);
  const [text, setText] = useState("");

  async function send(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/disputes/${token}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const result = (await res.json()) as { ok: boolean; error?: string };
      if (!result.ok) setError(result.error ?? "That did not work. Try again.");
      else router.refresh();
    } catch {
      setError("That did not work. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {canAppeal && (
        <div className="card p-5">
          <p className="font-semibold text-white">Think the decision is wrong?</p>
          <p className="mt-1 text-sm text-slate-400">
            You can appeal once{appealDeadline ? `, until ${appealDeadline}` : ""}. A senior admin looks at the whole case again.
          </p>
          {appealing ? (
            <>
              <textarea
                className="input mt-3 min-h-[120px]"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={4000}
                placeholder="What did the decision get wrong? Point to the evidence."
              />
              <button type="button" className="btn-amber mt-3 w-full sm:w-auto" disabled={busy || text.trim().length < 40} onClick={() => send("appeal", { text })}>
                Send appeal
              </button>
            </>
          ) : (
            <button type="button" className="btn-secondary mt-3 w-full sm:w-auto" onClick={() => setAppealing(true)}>
              Appeal this decision
            </button>
          )}
        </div>
      )}

      {showPrivacy && (
        <div className="card p-5">
          <p className="font-semibold text-white">Public case gallery</p>
          <p className="mt-1 text-sm text-slate-400">
            Decided cases can be shown in the public gallery as a short anonymous summary written for us and checked by our team. No names, photos, videos or addresses are ever shown.
            {optedOut ? " You have opted out, so this case will not be shown." : " If either side opts out, it is not shown."}
          </p>
          <button type="button" className="btn-secondary mt-3 w-full sm:w-auto" disabled={busy} onClick={() => send(optedOut ? "opt_in" : "opt_out")}>
            {optedOut ? "Allow an anonymous summary" : "Keep my case out of the gallery"}
          </button>
        </div>
      )}

      {canWithdraw && (
        <button
          type="button"
          className="text-sm text-slate-400 underline hover:text-slate-200"
          disabled={busy}
          onClick={() => {
            if (window.confirm("Withdraw this case? It will be closed and the other side told nothing more.")) send("withdraw");
          }}
        >
          Withdraw this case
        </button>
      )}

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    </div>
  );
}
