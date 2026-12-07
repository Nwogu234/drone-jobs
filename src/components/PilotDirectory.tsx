"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MARKET_LIST, getMarket, type MarketCode } from "@/config/markets";
import { SERVICE_LIST, getService, type ServiceSlug } from "@/config/services";
import { profileHref, quoteHref } from "@/lib/pilot-links";
import type { PublicPilot } from "@/lib/types";

/** A pilot's portfolio summary for their card: how many items and the first few thumbnails. */
export interface CardWork {
  count: number;
  thumbs: { url: string; video: boolean }[];
}

type StatusFilter = "all" | "verified" | "pro";

interface PilotDirectoryProps {
  pilots: PublicPilot[];
  initialCountry?: MarketCode | "";
  initialService?: ServiceSlug | "";
  initialStatus?: StatusFilter;
  initialLicence?: string;
  /** Portfolio summaries by pilot id. */
  work?: Record<string, CardWork>;
}

export default function PilotDirectory({
  pilots,
  initialCountry = "",
  initialService = "",
  initialStatus = "all",
  initialLicence = "",
  work = {},
}: PilotDirectoryProps) {
  const [country, setCountry] = useState<MarketCode | "">(initialCountry);
  const [service, setService] = useState<ServiceSlug | "">(initialService);
  const [status, setStatus] = useState<StatusFilter>(initialStatus);
  const [licence, setLicence] = useState(initialLicence);

  // Licence tiers: the chosen country's, or every tier listed pilots hold.
  const licences = useMemo(() => {
    const market = country ? getMarket(country) : undefined;
    if (market) return market.certificationLevels;
    return Array.from(new Set(pilots.map((p) => p.certification_level).filter((l): l is string => Boolean(l)))).sort();
  }, [country, pilots]);

  // The address follows the filters, so a reload or a shared link keeps the view (Manus 42).
  useEffect(() => {
    const params = new URLSearchParams();
    if (country) params.set("country", country);
    if (service) params.set("service", service);
    if (status !== "all") params.set("status", status);
    if (licence) params.set("licence", licence);
    const query = params.toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }, [country, service, status, licence]);

  const filtered = useMemo(() => {
    return pilots
      .filter((p) => !country || p.country_code === country)
      .filter((p) => !service || p.specialties?.includes(service))
      .filter((p) => !licence || p.certification_level === licence)
      .filter((p) => {
        if (status === "pro") return Boolean(p.is_pro);
        if (status === "verified") return Boolean(p.is_verified);
        return true;
      })
      .sort((a, b) => Number(Boolean(b.is_pro)) - Number(Boolean(a.is_pro)));
  }, [pilots, country, service, status, licence]);

  const hasFilters = Boolean(country || service || status !== "all" || licence);

  return (
    <div>
      <div className="card overflow-hidden">
        <p className="panel-head">
          <span>Filter the roster</span>
          <span className="text-slate-500" aria-hidden="true">
            {filtered.length} of {pilots.length}
          </span>
        </p>
      <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
        <div>
          <label htmlFor="filter-country" className="label">
            Country
          </label>
          <select
            id="filter-country"
            className="input"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value as MarketCode | "");
              setLicence("");
            }}
          >
            <option value="">All countries</option>
            {MARKET_LIST.map((m) => (
              <option key={m.code} value={m.code}>
                {m.flag} {m.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-service" className="label">
            Service specialty
          </label>
          <select
            id="filter-service"
            className="input"
            value={service}
            onChange={(e) => setService(e.target.value as ServiceSlug | "")}
          >
            <option value="">All services</option>
            {SERVICE_LIST.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.shortName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-status" className="label">
            Status
          </label>
          <select
            id="filter-status"
            className="input"
            value={status}
            onChange={(e) => setStatus(e.target.value as StatusFilter)}
          >
            <option value="all">All listed pilots</option>
            <option value="verified">Verified</option>
            <option value="pro">Pro Verified only</option>
          </select>
        </div>
        <div>
          <label htmlFor="filter-licence" className="label">
            Licence tier
          </label>
          <select id="filter-licence" className="input" value={licence} onChange={(e) => setLicence(e.target.value)}>
            <option value="">Any licence</option>
            {licences.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 text-sm text-slate-400">
        <p aria-live="polite" className="readout text-xs">
          {filtered.length} pilot{filtered.length === 1 ? "" : "s"} on the roster
        </p>
        {hasFilters && (
          <button
            type="button"
            className="prose-link min-h-[44px] sm:min-h-0"
            onClick={() => {
              setCountry("");
              setService("");
              setStatus("all");
              setLicence("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="card mt-5 p-8 text-center">
          <p className="readout-label">Roster clear</p>
          <p className="mt-2 text-lg font-semibold text-white">
            {pilots.length === 0
              ? "Founding Pilot spots are open"
              : "No pilots match these filters yet"}
          </p>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">
            Send a brief anyway. We hand-match it to the nearest licensed pilots. If you fly
            commercially, claim a free Founding Pilot spot and be the first listed here.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href={country ? `/${country}#quote` : "/#quote"} className="btn-primary">
              Send a brief
            </Link>
            <Link href={country ? `/join?country=${country}` : "/join"} className="btn-secondary">
              List my drone business
            </Link>
          </div>
        </div>
      ) : (
        <ul className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((pilot) => {
            const market = getMarket(pilot.country_code);
            return (
              <li
                key={pilot.id}
                className={`card relative flex flex-col overflow-hidden ${
                  pilot.is_pro ? "border-amber-400/40" : ""
                }`}
              >
                {/* Licence card header: issuing regulator and card reference. */}
                <div
                  className={`flex items-center justify-between gap-3 border-b px-5 py-2.5 ${
                    pilot.is_pro
                      ? "border-amber-400/30 bg-gradient-to-r from-amber-400/15 via-amber-300/5 to-transparent"
                      : "border-slate-800 bg-slate-950/50"
                  }`}
                >
                  <p className="readout text-[11px] font-semibold text-slate-300">
                    <span aria-hidden="true">{market?.flag}</span>{" "}
                    {market ? `${market.regulatorShort} · ` : ""}Commercial operator
                  </p>
                  {pilot.is_pro ? (
                    <p className="readout text-[11px] font-semibold text-amber-300">★ Pro</p>
                  ) : (
                    <p className="readout hidden text-[11px] text-slate-500 sm:block">
                      No. {pilot.id.replace(/-/g, "").slice(0, 6).toUpperCase()}
                    </p>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold leading-snug text-white">
                        <Link href={profileHref(pilot.id)} className="hover:text-brand-200">
                          {pilot.business_name}
                        </Link>
                      </h2>
                      <p className="mt-0.5 text-sm text-slate-400">
                        {pilot.city}
                        {market ? `, ${market.name}` : ""}
                      </p>
                    </div>
                    {pilot.is_verified && (
                      <>
                        <span className="badge shrink-0 border-emerald-500/40 bg-emerald-500/10 text-emerald-200 sm:hidden">
                          ✓ Verified
                        </span>
                        <span
                          className="readout hidden h-[68px] w-[68px] shrink-0 -rotate-12 flex-col items-center justify-center rounded-full border-2 border-emerald-400/70 text-[10px] font-bold leading-tight text-emerald-300 outline-dashed outline-1 -outline-offset-4 outline-emerald-400/40 sm:flex"
                          title="Verified pilot"
                        >
                          <span aria-hidden="true" className="text-sm leading-none">
                            ✓
                          </span>
                          Verified
                        </span>
                      </>
                    )}
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-dashed border-slate-800 pt-4">
                    <div className="col-span-2">
                      <dt className="readout-label">Licence tier</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-brand-200">
                        {pilot.certification_level}
                      </dd>
                    </div>
                    <div>
                      <dt className="readout-label">Insurance</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-white">
                        {pilot.has_commercial_insurance ? "Commercial cover" : "Ask the pilot"}
                      </dd>
                    </div>
                    <div>
                      <dt className="readout-label">Range</dt>
                      <dd className="readout mt-0.5 text-sm font-semibold normal-case text-white">
                        {pilot.travel_radius_km ?? 50} km
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="readout-label">Drone gear</dt>
                      <dd className="mt-0.5 text-sm text-slate-200">
                        {pilot.drone_models || "On request"}
                      </dd>
                    </div>
                  </dl>

                  <ul className="mt-4 flex flex-1 flex-wrap content-start gap-1.5">
                    {(pilot.specialties ?? []).map((slug) => (
                      <li
                        key={slug}
                        className="rounded-md border border-slate-800 bg-slate-950/50 px-2 py-0.5 text-xs text-slate-300"
                      >
                        {getService(slug)?.shortName ?? slug}
                      </li>
                    ))}
                  </ul>

                  {work[pilot.id] && work[pilot.id].count > 0 && (
                    <Link
                      href={profileHref(pilot.id)}
                      className="mt-4 block"
                      aria-label={`See ${work[pilot.id].count} photos and videos by ${pilot.business_name}`}
                    >
                      <span className="grid grid-cols-3 gap-1.5">
                        {work[pilot.id].thumbs.map((thumb) => (
                          <span key={thumb.url} className="relative block aspect-[4/3] overflow-hidden rounded-md bg-slate-900">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={thumb.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                            {thumb.video && (
                              <span className="absolute inset-0 flex items-center justify-center text-white">
                                <span className="rounded-full bg-slate-950/70 px-2 py-0.5 text-xs">▶</span>
                              </span>
                            )}
                          </span>
                        ))}
                      </span>
                      <span className="mt-1.5 block text-sm font-medium text-brand-300">
                        See their work ({work[pilot.id].count}) <span aria-hidden="true">→</span>
                      </span>
                    </Link>
                  )}

                  <div className="mt-5 flex items-center gap-3">
                    <Link href={quoteHref(pilot)} className="btn-primary flex-1 !py-2.5">
                      Request a quote
                    </Link>
                    {pilot.portfolio_url && (
                      <a
                        href={pilot.portfolio_url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="btn-secondary !px-4 !py-2.5"
                      >
                        Portfolio
                      </a>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
