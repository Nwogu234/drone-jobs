"use client";

import { useState } from "react";

type Role = "client" | "pilot";

export default function RaiseDisputeForm() {
  const [role, setRole] = useState<Role>("client");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/disputes/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          email: form.get("email"),
          job_reference: form.get("job_reference"),
          other_party: form.get("other_party"),
          website: form.get("website"),
        }),
      });
      const result = (await response.json()) as { ok: boolean; message?: string; error?: string };
      if (!result.ok) setError(result.error ?? "Your request was not sent. Try again.");
      else setSent(result.message ?? "Check your email.");
    } catch {
      setError("Your request was not sent. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="card p-6" role="status">
        <p className="readout text-xs text-emerald-300">Link requested</p>
        <p className="mt-2 text-slate-200">{sent}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card p-5 sm:p-6">
      <p className="readout-label">Open a case</p>
      <fieldset className="mt-3">
        <legend className="label">I am the</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["client", "pilot"] as Role[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRole(value)}
              aria-pressed={role === value}
              className={`btn ${role === value ? "bg-brand-500 text-slate-950" : "border border-slate-700 bg-slate-900 text-slate-200"}`}
            >
              {value === "client" ? "Client" : "Pilot"}
            </button>
          ))}
        </div>
      </fieldset>

      <label htmlFor="dl-ref" className="label mt-4">Job reference</label>
      <input id="dl-ref" name="job_reference" className="input font-mono uppercase" placeholder="DJ-1A2B3C4D" required autoComplete="off" />
      <p className="mt-1 text-xs text-slate-500">It is in the emails we sent about the job.</p>

      <label htmlFor="dl-email" className="label mt-4">
        {role === "client" ? "The email you posted the job with" : "The email on your pilot listing"}
      </label>
      <input id="dl-email" name="email" type="email" className="input" required autoComplete="email" />

      {role === "client" && (
        <>
          <label htmlFor="dl-other" className="label mt-4">Pilot&apos;s business name or email</label>
          <input id="dl-other" name="other_party" className="input" required />
        </>
      )}

      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}
      <button type="submit" className="btn-primary mt-5 w-full" disabled={busy}>
        {busy ? "Checking…" : "Email me a private link"}
      </button>
      <p className="mt-3 text-xs text-slate-500">
        We email the link to the address on the job, so only the people involved can open a case. See our{" "}
        <a href="/terms#dispute-lab" className="underline">Dispute Lab terms</a> and{" "}
        <a href="/privacy" className="underline">Privacy Policy</a>.
      </p>
    </form>
  );
}
