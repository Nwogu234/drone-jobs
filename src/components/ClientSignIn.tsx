"use client";

import { useState, type FormEvent } from "react";

/** Sign-in form for clients: we email a private link, no password. */
export default function ClientSignIn({ defaultEmail = "" }: { defaultEmail?: string }) {
  const [email, setEmail] = useState(defaultEmail);
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError(null);
    try {
      const response = await fetch("/api/account/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, website }),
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
      <div className="card mt-6 p-5" role="status">
        <p className="readout-label !text-emerald-300">Check your inbox</p>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          If <span className="text-white">{email}</span> has asked us for quotes, a sign-in link is on its
          way. Open it on this phone or computer. It can take a minute or two, so check your spam folder too.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card mt-6 p-5" noValidate>
      <label htmlFor="client-email" className="label">
        Email you used when you asked for quotes
      </label>
      <input
        id="client-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        className="input"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        maxLength={254}
      />
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
      />
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}
      <button type="submit" className="btn-primary mt-4 w-full sm:w-auto" disabled={sending}>
        {sending ? "Sending..." : "Email me a sign-in link"}
      </button>
      <p className="mt-3 text-xs leading-relaxed text-slate-500">No password to remember. We email you a private link each time.</p>
    </form>
  );
}
