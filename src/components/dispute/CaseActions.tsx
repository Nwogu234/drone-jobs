"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const MIN_APPEAL_CHARS = 40;

interface Props {
  token: string;
  canAppeal: boolean;
  appealDeadline: string | null;
  canWithdraw: boolean;
  /** This side has a takedown request waiting for our decision. */
  requested: boolean;
  showPrivacy: boolean;
}

export default function CaseActions({ token, canAppeal, appealDeadline, canWithdraw, requested, showPrivacy }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appealing, setAppealing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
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
            Each case can be appealed once, by either side{appealDeadline ? `, until ${appealDeadline}` : ""}. A senior admin looks at the whole case again, for both sides.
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
              {text.trim().length < MIN_APPEAL_CHARS && (
                <p className="mt-2 text-xs text-slate-400">
                  Write at least {MIN_APPEAL_CHARS} characters ({MIN_APPEAL_CHARS - text.trim().length} more) so the reviewer knows what to look at.
                </p>
              )}
              <button type="button" className="btn-amber mt-3 w-full sm:w-auto" disabled={busy || text.trim().length < MIN_APPEAL_CHARS} onClick={() => send("appeal", { text })}>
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
            We may show any decided case in the public gallery as a short anonymous summary checked by our team. No names, photos, videos or addresses are ever shown.
            You can ask us to keep it out of the gallery and tell us why. The final decision is ours. See our <a href="/terms#dispute-lab" className="text-brand-300 underline">terms</a>.
          </p>
          {requested ? (
            <p className="mt-3 text-sm text-amber-200">You have asked us to keep this case out of the gallery. We will email you our decision.</p>
          ) : asking ? (
            <>
              <textarea
                className="input mt-3 min-h-[100px]"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={2000}
                placeholder="Why should this case not be shown? For example, it could identify you."
              />
              {reason.trim().length < 20 && <p className="mt-2 text-xs text-slate-400">Write at least 20 characters ({20 - reason.trim().length} more).</p>}
              <button type="button" className="btn-secondary mt-3 w-full sm:w-auto" disabled={busy || reason.trim().length < 20} onClick={() => send("gallery_request", { text: reason })}>
                Send request
              </button>
            </>
          ) : (
            <button type="button" className="btn-secondary mt-3 w-full sm:w-auto" onClick={() => setAsking(true)}>
              Ask us to keep it out of the gallery
            </button>
          )}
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
