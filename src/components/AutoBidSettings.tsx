"use client";

import { useState, type FormEvent } from "react";

export interface RuleDraft {
  service_slug: string;
  name: string;
  isSpecialty: boolean;
  suggested: { from: number; to: number };
  is_active: boolean;
  price_from: string;
  price_to: string;
  max_distance_km: string;
  urgencies: string[];
  message: string;
  /** Credits each automatic quote for this service spends. */
  credits: number;
}

interface AutoBidSettingsProps {
  token: string;
  currency: string;
  radiusKm: number;
  drafts: RuleDraft[];
  urgencyOptions: { value: string; label: string }[];
  /** Most automatic quotes a week, or null for no limit. */
  weeklyCap: number | null;
}

export default function AutoBidSettings({
  token,
  currency,
  radiusKm,
  drafts,
  urgencyOptions,
  weeklyCap,
}: AutoBidSettingsProps) {
  const [rules, setRules] = useState<RuleDraft[]>(drafts);
  const [cap, setCap] = useState(weeklyCap ? String(weeklyCap) : "");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [showAll, setShowAll] = useState(!drafts.some((d) => d.isSpecialty));

  function update(slug: string, patch: Partial<RuleDraft>) {
    setStatus(null);
    setRules((all) => all.map((r) => (r.service_slug === slug ? { ...r, ...patch } : r)));
  }

  function toggleUrgency(rule: RuleDraft, value: string) {
    const next = rule.urgencies.includes(value)
      ? rule.urgencies.filter((u) => u !== value)
      : [...rule.urgencies, value];
    update(rule.service_slug, { urgencies: next });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const response = await fetch("/api/pilot/bids", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, rules, weekly_cap: cap }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string; active?: number }
        | null;
      if (!response.ok || !data?.ok) {
        setStatus({ ok: false, text: data?.error ?? "Your settings were not saved. Try again." });
        return;
      }
      const active = data.active ?? 0;
      setStatus({
        ok: true,
        text:
          active > 0
            ? `Saved. Automatic bids are on for ${active} service${active === 1 ? "" : "s"}.`
            : "Saved. Automatic bids are off. You will still get job alerts by email.",
      });
    } catch {
      setStatus({ ok: false, text: "We could not reach the server. Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  }

  const visible = showAll ? rules : rules.filter((r) => r.isSpecialty || r.is_active);
  const hiddenCount = rules.length - visible.length;

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      {visible.map((rule) => {
        const id = `bid-${rule.service_slug}`;
        return (
          <fieldset
            key={rule.service_slug}
            className={`card p-5 transition-colors ${rule.is_active ? "border-brand-500/50" : ""}`}
          >
            <div className="flex items-center justify-between gap-4">
              <legend className="text-lg font-semibold text-white">{rule.name}</legend>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-cyan-500"
                  checked={rule.is_active}
                  onChange={(e) => update(rule.service_slug, { is_active: e.target.checked })}
                />
                {rule.is_active ? "Bidding" : "Off"}
              </label>
            </div>

            <p className="mt-1 text-xs text-slate-400">Each automatic quote costs {rule.credits} credits, only when it is sent.</p>

            {rule.is_active && (
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor={`${id}-from`} className="label">
                      Price from ({currency})
                    </label>
                    <input
                      id={`${id}-from`}
                      className="input"
                      inputMode="numeric"
                      value={rule.price_from}
                      onChange={(e) => update(rule.service_slug, { price_from: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor={`${id}-to`} className="label">
                      Up to <span className="text-slate-500">(optional)</span>
                    </label>
                    <input
                      id={`${id}-to`}
                      className="input"
                      inputMode="numeric"
                      value={rule.price_to}
                      onChange={(e) => update(rule.service_slug, { price_to: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor={`${id}-km`} className="label">
                      Max distance (km)
                    </label>
                    <input
                      id={`${id}-km`}
                      className="input"
                      inputMode="numeric"
                      placeholder={`${radiusKm} (your radius)`}
                      value={rule.max_distance_km}
                      onChange={(e) => update(rule.service_slug, { max_distance_km: e.target.value })}
                    />
                  </div>
                </div>
                <p className="-mt-2 text-xs text-slate-500">
                  Typical local price: {currency}
                  {rule.suggested.from.toLocaleString("en-GB")} to {currency}
                  {rule.suggested.to.toLocaleString("en-GB")}.
                </p>

                <div>
                  <p className="label">Bid on jobs needed</p>
                  <div className="flex flex-wrap gap-2">
                    {urgencyOptions.map((u) => {
                      const on = rule.urgencies.includes(u.value);
                      return (
                        <button
                          key={u.value}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleUrgency(rule, u.value)}
                          className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            on
                              ? "border-brand-400 bg-brand-500/15 text-brand-200"
                              : "border-slate-700 bg-slate-900 text-slate-400"
                          }`}
                        >
                          {u.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor={`${id}-msg`} className="label">
                    Message to the client <span className="text-slate-500">(optional)</span>
                  </label>
                  <textarea
                    id={`${id}-msg`}
                    className="input min-h-[5rem]"
                    maxLength={600}
                    placeholder="e.g. Usually on site within 48 hours. Report with annotated photos the next day."
                    value={rule.message}
                    onChange={(e) => update(rule.service_slug, { message: e.target.value })}
                  />
                </div>
              </div>
            )}
          </fieldset>
        );
      })}

      {hiddenCount > 0 && (
        <button type="button" className="text-sm text-brand-300 underline" onClick={() => setShowAll(true)}>
          Show {hiddenCount} more service{hiddenCount === 1 ? "" : "s"}
        </button>
      )}

      <div className="card p-5">
        <label htmlFor="weekly-cap" className="label">
          Most automatic quotes per week <span className="text-slate-500">(optional)</span>
        </label>
        <input
          id="weekly-cap"
          className="input !w-32"
          inputMode="numeric"
          placeholder="No limit"
          value={cap}
          onChange={(e) => {
            setStatus(null);
            setCap(e.target.value.replace(/[^\d]/g, "").slice(0, 3));
          }}
        />
        <p className="mt-2 text-xs text-slate-400">
          A cap on spending: once this many automatic quotes have gone out in 7 days, new jobs come to you as alerts instead.
        </p>
      </div>

      {/* Not sticky on phones, where it covered the fields above it (Manus 10). */}
      <div className="z-10 sm:sticky sm:bottom-3 flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-950/95 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p
          role="status"
          className={`text-sm ${status ? (status.ok ? "text-emerald-300" : "text-red-300") : "text-slate-400"}`}
        >
          {status?.text ?? "Quotes are a starting price. You confirm the final price with the client."}
        </p>
        <button type="submit" className="btn-primary shrink-0" disabled={saving}>
          {saving ? "Saving..." : "Save automatic bids"}
        </button>
      </div>
    </form>
  );
}
