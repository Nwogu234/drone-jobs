"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Endpoint = "/api/pilot/settings" | "/api/account/settings";

async function post(endpoint: Endpoint, body: Record<string, unknown>) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as
    | { ok?: boolean; error?: string; path?: string }
    | null;
  if (!response.ok || !data?.ok) throw new Error(data?.error ?? "That did not save. Try again.");
  return data;
}

/** One button that runs one settings action, with an optional "are you sure?" step. */
export function ActionButton({
  endpoint,
  body,
  label,
  busyLabel = "Saving…",
  confirm,
  danger,
  then = "refresh",
}: {
  endpoint: Endpoint;
  body: Record<string, unknown>;
  label: string;
  busyLabel?: string;
  confirm?: string;
  danger?: boolean;
  /** What happens after success: reload the page, or follow the path the server returns, or go to a page. */
  then?: "refresh" | "follow" | { href: string };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (confirm && !window.confirm(confirm)) return;
    setBusy(true);
    setError(null);
    try {
      const data = await post(endpoint, body);
      if (then === "follow" && data.path) {
        router.replace(data.path);
      } else if (typeof then === "object") {
        window.location.href = then.href;
        return;
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className={`btn-secondary !min-h-[44px] !px-4 !py-2 text-sm ${danger ? "!border-red-400/60 !text-red-200" : ""}`}
      >
        {busy ? busyLabel : label}
      </button>
      {error && (
        <p className="mt-2 text-sm text-red-300" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** An email on/off switch that saves straight away. */
export function EmailChoice({
  endpoint,
  name,
  title,
  onText,
  offText,
  initialOn,
  extra,
}: {
  endpoint: Endpoint;
  name: string;
  title: string;
  onText: string;
  offText: string;
  initialOn: boolean;
  extra?: Record<string, unknown>;
}) {
  const [on, setOn] = useState(initialOn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      await post(endpoint, { ...extra, action: "emails", [name]: !on });
      setOn(!on);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <p className="font-semibold text-white">{title}</p>
        <p className="mt-0.5 text-sm text-slate-400">{on ? onText : offText}</p>
        {error && (
          <p className="mt-1 text-sm text-red-300" role="alert">
            {error}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={title}
        disabled={busy}
        onClick={toggle}
        className={`relative mt-1 h-7 w-12 shrink-0 rounded-full border transition ${
          on ? "border-brand-400 bg-brand-500/60" : "border-slate-600 bg-slate-800"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-6" : "left-0.5"}`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

/** "Close my account": asks for an optional reason, then sends the request. */
export function CloseAccountRequest({
  endpoint,
  extra,
  warning,
}: {
  endpoint: Endpoint;
  extra?: Record<string, unknown>;
  warning: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await post(endpoint, { ...extra, action: "close", reason });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-secondary !min-h-[44px] !border-red-400/60 !px-4 !py-2 text-sm !text-red-200"
      >
        Close my account
      </button>
    );
  }
  return (
    <div className="rounded-xl border border-red-400/40 bg-red-500/5 p-4">
      <p className="text-sm leading-relaxed text-red-100">{warning}</p>
      <label htmlFor="close-reason" className="label mt-3">
        Why are you leaving? <span className="text-slate-500">(optional, helps us improve)</span>
      </label>
      <textarea
        id="close-reason"
        className="input min-h-[80px]"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={500}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={send}
          disabled={busy}
          className="btn-secondary !min-h-[44px] !border-red-400/60 !px-4 !py-2 text-sm !text-red-200"
        >
          {busy ? "Sending…" : "Yes, close my account"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary !min-h-[44px] !px-4 !py-2 text-sm">
          Keep my account
        </button>
      </div>
      {error && (
        <p className="mt-2 text-sm text-red-300" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
