"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

/** A client edits their name and phone number. */
export default function ClientProfileForm({ name, phone }: { name: string; phone: string }) {
  const router = useRouter();
  const [nameValue, setName] = useState(name);
  const [phoneValue, setPhone] = useState(phone);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const response = await fetch("/api/account/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nameValue, phone: phoneValue }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Your details were not saved. Try again.");
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError("We could not reach the server. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-5 sm:p-6" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="client-name" className="label">
            Your name
          </label>
          <input
            id="client-name"
            className="input"
            value={nameValue}
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
            maxLength={120}
            autoComplete="name"
            required
          />
        </div>
        <div>
          <label htmlFor="client-phone" className="label">
            Phone <span className="text-slate-500">(optional)</span>
          </label>
          <input
            id="client-phone"
            className="input"
            value={phoneValue}
            onChange={(e) => {
              setPhone(e.target.value);
              setSaved(false);
            }}
            maxLength={40}
            inputMode="tel"
            autoComplete="tel"
          />
        </div>
      </div>
      <p className="text-xs text-slate-500">
        The pilot you choose gets these details so they can call you about the job. New requests use them too.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving…" : "Save my details"}
        </button>
        {saved && (
          <p className="text-sm text-emerald-300" role="status">
            Saved.
          </p>
        )}
        {error && (
          <p className="text-sm text-red-300" role="alert">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
