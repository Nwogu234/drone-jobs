"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

/**
 * The one onboarding step after a client opens their first link: their
 * account already exists, filled in from their request. They check it and go.
 */
export default function ClientWelcome({ name, phone, email }: { name: string; phone: string; email: string }) {
  const router = useRouter();
  const [nameValue, setName] = useState(name);
  const [phoneValue, setPhone] = useState(phone);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/account/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nameValue, phone: phoneValue }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "That did not go through. Try again.");
        return;
      }
      router.replace("/account");
      router.refresh();
    } catch {
      setError("We could not reach the server. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="card overflow-hidden" noValidate>
      <div className="panel-head">
        <span>Account created</span>
        <span className="text-emerald-300">Step 1 of 1</span>
      </div>
      <div className="p-5 sm:p-6">
        <h2 className="text-xl font-bold text-white">Welcome to your quotes dashboard</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          Your free account is ready for <span className="text-white">{email}</span>. Every quote pilots send you
          lands here, side by side, and you choose your pilot with one tap. Check your details so pilots can reach you.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="welcome-name" className="label">
              Your name
            </label>
            <input
              id="welcome-name"
              className="input"
              autoComplete="name"
              value={nameValue}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              required
            />
          </div>
          <div>
            <label htmlFor="welcome-phone" className="label">
              Phone (optional)
            </label>
            <input
              id="welcome-phone"
              className="input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phoneValue}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={40}
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-300">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-primary w-full sm:w-auto" disabled={saving}>
            {saving ? "Saving..." : "Looks right, show my quotes"}
          </button>
          <p className="text-xs leading-relaxed text-slate-500">No password: to sign in again, use the link in any of our emails.</p>
        </div>
      </div>
    </form>
  );
}
