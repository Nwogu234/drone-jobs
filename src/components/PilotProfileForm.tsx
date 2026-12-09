"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { SERVICE_LIST } from "@/config/services";

export interface PilotProfileValues {
  business_name: string;
  contact_name: string;
  whatsapp_phone: string;
  city: string;
  postal_code: string;
  travel_radius_km: number;
  regulator_license_id: string;
  certification_level: string;
  specialties: string[];
  drone_models: string;
  portfolio_url: string;
  bio: string;
}

interface MarketInfo {
  name: string;
  postalCodeLabel: string;
  licenseLabel: string;
  regulatorShort: string;
  regulator: string;
  insurance: string;
  certificationLevels: string[];
}

/** A pilot edits their own profile: what clients see, plus how we reach them. */
export default function PilotProfileForm({
  token,
  initial,
  market,
  radiusOptions,
  bioMax,
  bioEnabled,
}: {
  token: string;
  initial: PilotProfileValues;
  market: MarketInfo;
  radiusOptions: number[];
  bioMax: number;
  bioEnabled: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [insured, setInsured] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const radii = Array.from(new Set([...radiusOptions, values.travel_radius_km])).sort((a, b) => a - b);

  function set<K extends keyof PilotProfileValues>(key: K, value: PilotProfileValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setSaved(null);
  }

  function toggleService(slug: string) {
    set(
      "specialties",
      values.specialties.includes(slug) ? values.specialties.filter((s) => s !== slug) : [...values.specialties, slug],
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(null);
    try {
      const response = await fetch("/api/pilot/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...values, has_commercial_insurance: insured }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string; field?: string; changed?: number; bioSaved?: boolean }
        | null;
      if (!response.ok || !data?.ok) {
        setError({ text: data?.error ?? "Your profile was not saved. Try again.", field: data?.field });
        if (data?.field) document.getElementById(`profile-${data.field}`)?.focus();
        return;
      }
      setSaved(
        data.changed === 0
          ? "Nothing had changed. Your profile is up to date."
          : data.bioSaved === false
            ? "Saved, except the \"about\" text, which switches on shortly."
            : "Saved. Clients see the new details straight away.",
      );
      router.refresh();
    } catch {
      setError({ text: "We could not reach the server. Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (field: string) =>
    error?.field === field ? (
      <p className="mt-1 text-sm text-red-300" role="alert">
        {error.text}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} className="card space-y-6 p-5 sm:p-6" noValidate>
      <p className="readout-label !text-amber-300">01 · Your business</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="profile-business_name" className="label">
            Business name
          </label>
          <input
            id="profile-business_name"
            className="input"
            value={values.business_name}
            onChange={(e) => set("business_name", e.target.value)}
            maxLength={120}
            required
          />
          {fieldError("business_name")}
        </div>
        <div>
          <label htmlFor="profile-contact_name" className="label">
            Your name
          </label>
          <input
            id="profile-contact_name"
            className="input"
            value={values.contact_name}
            onChange={(e) => set("contact_name", e.target.value)}
            maxLength={120}
            autoComplete="name"
            required
          />
          {fieldError("contact_name")}
        </div>
        <div>
          <label htmlFor="profile-whatsapp_phone" className="label">
            WhatsApp number <span className="text-slate-500">(optional)</span>
          </label>
          <input
            id="profile-whatsapp_phone"
            className="input"
            value={values.whatsapp_phone}
            onChange={(e) => set("whatsapp_phone", e.target.value)}
            maxLength={40}
            inputMode="tel"
            autoComplete="tel"
            placeholder="+44 7700 900123"
          />
          {fieldError("whatsapp_phone")}
        </div>
        <div>
          <label htmlFor="profile-portfolio_url" className="label">
            Website <span className="text-slate-500">(optional)</span>
          </label>
          <input
            id="profile-portfolio_url"
            className="input"
            value={values.portfolio_url}
            onChange={(e) => set("portfolio_url", e.target.value)}
            maxLength={300}
            inputMode="url"
            placeholder="https://"
          />
          {fieldError("portfolio_url")}
        </div>
      </div>
      {bioEnabled && (
        <div>
          <label htmlFor="profile-bio" className="label">
            About your business <span className="text-slate-500">(shown on your public profile)</span>
          </label>
          <textarea
            id="profile-bio"
            className="input min-h-[120px]"
            value={values.bio}
            onChange={(e) => set("bio", e.target.value)}
            maxLength={bioMax}
            placeholder="e.g. Roof and chimney surveys across Manchester since 2019. Fast turnaround, reports the same day."
          />
          <p className="mt-1 text-xs text-slate-500">
            {values.bio.length}/{bioMax}. No phone numbers, emails or links: clients get your details when you quote.
          </p>
          {fieldError("bio")}
        </div>
      )}

      <p className="readout-label !text-amber-300 border-t border-dashed border-slate-800 pt-5">02 · Where you work</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="profile-city" className="label">
            Base city
          </label>
          <input
            id="profile-city"
            className="input"
            value={values.city}
            onChange={(e) => set("city", e.target.value)}
            maxLength={100}
            required
          />
          {fieldError("city")}
        </div>
        <div>
          <label htmlFor="profile-postal_code" className="label">
            {market.postalCodeLabel}
          </label>
          <input
            id="profile-postal_code"
            className="input"
            value={values.postal_code}
            onChange={(e) => set("postal_code", e.target.value)}
            maxLength={40}
            required
          />
          {fieldError("postal_code")}
        </div>
        <div>
          <label htmlFor="profile-travel_radius_km" className="label">
            How far you travel
          </label>
          <select
            id="profile-travel_radius_km"
            className="input"
            value={values.travel_radius_km}
            onChange={(e) => set("travel_radius_km", Number(e.target.value))}
          >
            {radii.map((km) => (
              <option key={km} value={km}>
                Up to {km} km
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="-mt-3 text-xs text-slate-500">
        Job alerts and automatic bids use this to find jobs near you. Your exact {market.postalCodeLabel.toLowerCase()} is
        never shown to clients.
      </p>

      <p className="readout-label !text-amber-300 border-t border-dashed border-slate-800 pt-5">03 · Licence</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="profile-regulator_license_id" className="label">
            {market.licenseLabel}
          </label>
          <input
            id="profile-regulator_license_id"
            className="input"
            value={values.regulator_license_id}
            onChange={(e) => set("regulator_license_id", e.target.value)}
            maxLength={80}
            required
          />
          {fieldError("regulator_license_id")}
        </div>
        <div>
          <label htmlFor="profile-certification_level" className="label">
            {market.regulatorShort} certification level
          </label>
          <select
            id="profile-certification_level"
            className="input"
            value={values.certification_level}
            onChange={(e) => set("certification_level", e.target.value)}
          >
            {!market.certificationLevels.includes(values.certification_level) && (
              <option value="">Select your certification</option>
            )}
            {market.certificationLevels.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
          {fieldError("certification_level")}
        </div>
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-700 bg-slate-950/40 p-4 text-sm text-slate-200">
        <input
          id="profile-has_commercial_insurance"
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-cyan-400"
          checked={insured}
          onChange={(e) => setInsured(e.target.checked)}
        />
        <span>
          I still hold current <strong className="text-white">{market.insurance}</strong> insurance and valid{" "}
          <strong className="text-white">{market.regulator}</strong> credentials, and can show proof to clients on
          request.
        </span>
      </label>
      {fieldError("has_commercial_insurance")}

      <p className="readout-label !text-amber-300 border-t border-dashed border-slate-800 pt-5">04 · Services and gear</p>
      <fieldset>
        <legend className="label">Services you offer</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {SERVICE_LIST.map((service) => {
            const checked = values.specialties.includes(service.slug);
            return (
              <label
                key={service.slug}
                className={`flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                  checked
                    ? "border-brand-400 bg-brand-500/10 text-white"
                    : "border-slate-700 bg-slate-950/40 text-slate-300 hover:border-slate-500"
                }`}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-cyan-400"
                  checked={checked}
                  onChange={() => toggleService(service.slug)}
                />
                <span>{service.name}</span>
              </label>
            );
          })}
        </div>
        <span id="profile-specialties" tabIndex={-1} />
        {fieldError("specialties")}
      </fieldset>
      <div>
        <label htmlFor="profile-drone_models" className="label">
          Drones and sensors <span className="text-slate-500">(optional)</span>
        </label>
        <input
          id="profile-drone_models"
          className="input"
          value={values.drone_models}
          onChange={(e) => set("drone_models", e.target.value)}
          maxLength={300}
          placeholder="e.g. DJI Mavic 3 Enterprise, Matrice 350 RTK + L2"
        />
      </div>

      <div className="flex flex-wrap items-center gap-4 border-t border-dashed border-slate-800 pt-5">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving…" : "Save my profile"}
        </button>
        {saved && (
          <p className="text-sm text-emerald-300" role="status">
            {saved}
          </p>
        )}
        {error && !error.field && (
          <p className="text-sm text-red-300" role="alert">
            {error.text}
          </p>
        )}
        {error?.field && (
          <p className="text-sm text-red-300" role="alert">
            Check the field marked above.
          </p>
        )}
      </div>
    </form>
  );
}
