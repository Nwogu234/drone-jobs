"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import BuyCredits, { type PackOption } from "@/components/BuyCredits";

interface LeadQuoteProps {
  code: string;
  cost: number;
  balance: number;
  currency: string;
  quotesIn: number;
  maxQuotes: number;
  paid: boolean;
  stripeReady: boolean;
  defaults: { priceFrom: string; priceTo: string; message: string };
  /** The typical local range, shown as a hint only so it is never sent by accident. */
  guide?: { from: string; to: string };
  packs: PackOption[];
  unlocked: {
    price: string;
    message: string | null;
    clientName: string;
    clientEmail: string;
    clientPhone: string | null;
    details: string | null;
  } | null;
}

export default function LeadQuote(props: LeadQuoteProps) {
  const { code, cost, balance, currency, quotesIn, maxQuotes, paid, stripeReady, defaults, guide, packs, unlocked } = props;
  const router = useRouter();
  const [priceFrom, setPriceFrom] = useState(defaults.priceFrom);
  const [priceTo, setPriceTo] = useState(defaults.priceTo);
  const [message, setMessage] = useState(defaults.message);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError(null);
    try {
      const response = await fetch("/api/lead/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, price_from: priceFrom, price_to: priceTo, message }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Your quote was not sent. Try again.");
        if (response.status === 402 || response.status === 409) router.refresh();
        return;
      }
      router.refresh();
    } catch {
      setError("We could not reach the server. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  if (unlocked) {
    return (
      <div className="card border-emerald-500/40 p-5 sm:p-6">
        <p className="readout-label !text-emerald-300">Quote sent · {unlocked.price}</p>
        <h2 className="mt-1 text-xl font-bold text-white">Now win the job: contact the client</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div>
            <dt className="text-slate-500">Client</dt>
            <dd className="font-semibold text-white">{unlocked.clientName}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Email</dt>
            <dd>
              <a href={`mailto:${unlocked.clientEmail}`} className="prose-link">
                {unlocked.clientEmail}
              </a>
            </dd>
          </div>
          {unlocked.clientPhone && (
            <div>
              <dt className="text-slate-500">Phone</dt>
              <dd className="flex flex-wrap gap-3">
                <a href={`tel:${unlocked.clientPhone}`} className="prose-link">
                  {unlocked.clientPhone}
                </a>
                <a
                  href={`https://wa.me/${unlocked.clientPhone.replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="prose-link"
                >
                  WhatsApp
                </a>
              </dd>
            </div>
          )}
          {unlocked.details && (
            <div>
              <dt className="text-slate-500">Project details</dt>
              <dd className="whitespace-pre-line text-slate-200">{unlocked.details}</dd>
            </div>
          )}
        </dl>
        <p className="mt-4 text-xs text-slate-500">
          The client has your quote by email, and their replies come straight to you.
        </p>
      </div>
    );
  }

  if (quotesIn >= maxQuotes) {
    return (
      <div className="card p-5">
        <p className="readout-label">Job full</p>
        <h2 className="mt-1 text-xl font-bold text-white">This job already has {maxQuotes} quotes</h2>
        <p className="mt-2 text-sm text-slate-400">
          Turn on instant alerts so you are one of the first next time.
        </p>
      </div>
    );
  }

  const enough = balance >= cost;
  const left = maxQuotes - quotesIn;

  return (
    <div className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold text-white">Quote on this job</h2>
        <p className="readout text-xs normal-case text-amber-300">
          {left} of {maxQuotes} quote spots left
        </p>
      </div>
      {paid && (
        <p className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100">
          Payment received. Your credits can take a few seconds to appear; refresh if you don&apos;t see them.
        </p>
      )}
      <p className="mt-2 text-sm text-slate-300">
        Costs <strong className="text-white">{cost} credits</strong>. You have{" "}
        <strong className={enough ? "text-white" : "text-red-300"}>{balance}</strong>.
      </p>

      {enough ? (
        <form onSubmit={send} className="mt-4 space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lead-from" className="label">
                Your price ({currency})
              </label>
              <input id="lead-from" className="input" inputMode="numeric" value={priceFrom} placeholder={guide?.from ? `e.g. ${guide.from}` : undefined} onChange={(e) => setPriceFrom(e.target.value)} />
            </div>
            <div>
              <label htmlFor="lead-to" className="label">
                Up to <span className="text-slate-500">(optional)</span>
              </label>
              <input id="lead-to" className="input" inputMode="numeric" value={priceTo} placeholder={guide?.to ? `e.g. ${guide.to}` : undefined} onChange={(e) => setPriceTo(e.target.value)} />
            </div>
          </div>
          <div>
            <label htmlFor="lead-msg" className="label">
              Message to the client <span className="text-slate-500">(optional)</span>
            </label>
            <textarea
              id="lead-msg"
              className="input min-h-[5rem]"
              maxLength={600}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="When you can fly, what they get, how fast."
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}
          <button type="submit" className="btn-primary w-full sm:w-auto" disabled={sending}>
            {sending ? "Sending..." : `Send quote · ${cost} credits`}
          </button>
          <p className="text-xs text-slate-500">
            You get the client&apos;s name, email and phone the moment you send. See our{" "}
            <a href="/terms#credits" className="underline">Terms</a> and <a href="/privacy" className="underline">Privacy Policy</a>.
          </p>
        </form>
      ) : (
        <div className="mt-4">
          <p className="mb-3 text-sm font-semibold text-white">Top up to quote before the spots go</p>
          <BuyCredits code={code} packs={packs} stripeReady={stripeReady} />
        </div>
      )}
    </div>
  );
}
