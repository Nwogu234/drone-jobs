"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

interface CreditJobOfferProps {
  code: string;
  stripeReady: boolean;
  currency: string;
  defaultAmount: string;
  /** Credits per unit of currency, bonus included. */
  creditsPerUnit: number;
}

/**
 * After quoting, a pilot can take payment for this job in credits: the client
 * pays us and the pilot gets credits with a bonus.
 */
export default function CreditJobOffer({ code, stripeReady, currency, defaultAmount, creditsPerUnit }: CreditJobOfferProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(defaultAmount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const value = Number(amount.replace(/[^\d.]/g, ""));
  const credits = Number.isFinite(value) && value > 0 ? Math.max(1, Math.round(value * creditsPerUnit)) : 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/lead/credit-job", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, amount }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "That did not go through. Try again.");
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
    <div className="card border-emerald-500/30 p-5">
      <p className="readout-label !text-emerald-300">Job for credits</p>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">
        Won this job? Instead of paying you in cash, the client can pay the agreed price to us as your
        payment agent, and you get it as credits with <strong className="text-white">25% more</strong>{" "}
        than buying them. Only if you choose it; normally clients pay you directly. You still do the job as normal.
      </p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-3 text-sm font-semibold text-emerald-300 underline">
          Turn this job into credits
        </button>
      ) : !stripeReady ? (
        <p className="mt-3 text-sm text-slate-400">Card payments are being switched on. This option opens soon.</p>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-3" noValidate>
          <div>
            <label htmlFor="credit-job-amount" className="label">
              Agreed price with the client ({currency})
            </label>
            <input
              id="credit-job-amount"
              className="input"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <p className="text-sm text-emerald-200">You get {credits.toLocaleString("en-GB")} credits once the client pays.</p>
          {error && (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}
          <button type="submit" className="btn !bg-emerald-500 !px-4 !py-2 text-slate-950 hover:!bg-emerald-400" disabled={busy}>
            {busy ? "Sending..." : "Send the client a payment link"}
          </button>
          <p className="text-xs text-slate-500">
            We email the client a secure payment link. It says you are their service provider and we
            collect the fee as your payment agent.
          </p>
        </form>
      )}
    </div>
  );
}
