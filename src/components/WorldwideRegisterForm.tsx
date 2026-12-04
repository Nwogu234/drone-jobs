"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import type { OtherCountry } from "@/config/countries";
import { SERVICE_LIST, type ServiceSlug } from "@/config/services";

/** Registration for pilots in countries where jobs are not open yet. */
export default function WorldwideRegisterForm({
  countries,
  initialCountry = "",
  source,
}: {
  countries: OtherCountry[];
  initialCountry?: string;
  source?: string;
}) {
  const [country, setCountry] = useState(initialCountry);
  const [specialties, setSpecialties] = useState<ServiceSlug[]>([]);
  const [launchUpdates, setLaunchUpdates] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ country: string; count: number | null; again: boolean } | null>(null);

  function toggle(slug: ServiceSlug) {
    setSpecialties((list) => (list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug]));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!country) return setError("Please choose your country.");
    if (specialties.length === 0) return setError("Please choose at least one service you offer.");
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    try {
      const response = await fetch("/api/pilots/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country_code: country,
          business_name: form.get("business_name"),
          contact_name: form.get("contact_name"),
          email: form.get("email"),
          city: form.get("city"),
          licence_ref: form.get("licence_ref"),
          website: form.get("website"),
          company_site: form.get("company_site"),
          specialties,
          launch_updates: launchUpdates,
          source,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        count?: number | null;
        country?: string;
        alreadyRegistered?: boolean;
      };
      if (!response.ok || !result.ok) {
        setError(result.error ?? "Something went wrong. Please try again.");
        return;
      }
      setDone({ country: result.country ?? "", count: result.count ?? null, again: Boolean(result.alreadyRegistered) });
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="card p-6" role="status">
        <p className="eyebrow">Registered</p>
        <h2 className="mt-2 text-xl font-bold text-white">
          {done.again ? "You were already registered" : "You're on the list"} for {done.country}
        </h2>
        {done.count !== null && (
          <p className="mt-2 text-slate-300">
            {done.count} {done.count === 1 ? "pilot has" : "pilots have"} registered for {done.country} so far.
          </p>
        )}
        <p className="mt-3 text-sm text-slate-400">
          We open a country once enough pilots and clients are there. Know another pilot in {done.country}? Send them this
          page.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-5 p-5 sm:p-6" noValidate>
      <div>
        <label htmlFor="ww-country" className="label">
          Country you fly in
        </label>
        <select id="ww-country" className="input" value={country} onChange={(e) => setCountry(e.target.value)} required>
          <option value="">Choose your country</option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="ww-business" className="label">Business or trading name</label>
          <input id="ww-business" name="business_name" className="input" required maxLength={120} autoComplete="organization" />
        </div>
        <div>
          <label htmlFor="ww-name" className="label">Your name</label>
          <input id="ww-name" name="contact_name" className="input" required maxLength={120} autoComplete="name" />
        </div>
        <div>
          <label htmlFor="ww-email" className="label">Email</label>
          <input id="ww-email" name="email" type="email" className="input" required maxLength={254} autoComplete="email" />
        </div>
        <div>
          <label htmlFor="ww-city" className="label">Base city</label>
          <input id="ww-city" name="city" className="input" required maxLength={100} autoComplete="address-level2" />
        </div>
        <div>
          <label htmlFor="ww-licence" className="label">
            Drone licence or operator number <span className="text-slate-500">(optional)</span>
          </label>
          <input id="ww-licence" name="licence_ref" className="input" maxLength={80} />
        </div>
        <div>
          <label htmlFor="ww-site" className="label">
            Website or portfolio <span className="text-slate-500">(optional)</span>
          </label>
          <input id="ww-site" name="website" className="input" maxLength={300} inputMode="url" />
        </div>
      </div>

      {/* Honeypot for bots: hidden from people and screen readers. */}
      <div className="hidden" aria-hidden="true">
        <input name="company_site" tabIndex={-1} autoComplete="off" />
      </div>

      <fieldset>
        <legend className="label">Services you offer</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {SERVICE_LIST.map((service) => {
            const checked = specialties.includes(service.slug);
            return (
              <label
                key={service.slug}
                className={`flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                  checked
                    ? "border-brand-400 bg-brand-500/10 text-white"
                    : "border-slate-700 bg-slate-950/40 text-slate-300 hover:border-slate-500"
                }`}
              >
                <input type="checkbox" className="h-4 w-4 accent-cyan-400" checked={checked} onChange={() => toggle(service.slug)} />
                <span>{service.shortName}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="flex items-start gap-2.5 text-sm text-slate-300">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-cyan-400"
          checked={launchUpdates}
          onChange={(e) => setLaunchUpdates(e.target.checked)}
        />
        <span>Email me when jobs open in my country. I can stop these at any time.</span>
      </label>

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-400">
          Free. Not shown publicly. See our <Link href="/privacy" className="underline">Privacy Policy</Link>.
        </p>
        <button type="submit" className="btn-amber !px-6" disabled={submitting}>
          {submitting ? "Registering..." : "Register for my country"}
        </button>
      </div>
    </form>
  );
}
