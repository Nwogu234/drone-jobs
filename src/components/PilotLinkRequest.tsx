"use client";

import { useState, type FormEvent } from "react";

export default function PilotLinkRequest() {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError(null);
    try {
      const response = await fetch("/api/pilot/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "That did not go through. Try again.");
        return;
      }
      setSent(true);
    } catch {
      setError("We could not reach the server. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="card mt-6 p-5">
        <p className="readout-label !text-emerald-300">Check your inbox</p>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          If <span className="text-white">{email}</span> belongs to a listed pilot, a private link is
          on its way. Your old link keeps working until you open the new one.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card mt-6 p-5" noValidate>
      <label htmlFor="pilot-link-email" className="label">
        Email you signed up with
      </label>
      <input
        id="pilot-link-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        className="input"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        maxLength={254}
      />
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}
      <button type="submit" className="btn-primary mt-4 w-full sm:w-auto" disabled={sending}>
        {sending ? "Sending..." : "Email me my link"}
      </button>
    </form>
  );
}
