"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { MARKET_LIST, findCityByName, getMarket, type MarketCode } from "@/config/markets";
import { SERVICE_LIST, getService, type ServiceSlug } from "@/config/services";
import type { PublicPilot } from "@/lib/types";

type StatusFilter = "all" | "verified" | "pro";

interface PilotDirectoryProps {
  pilots: PublicPilot[];
  initialCountry?: MarketCode | "";
  initialService?: ServiceSlug | "";
  initialStatus?: StatusFilter;
}

function quoteHref(pilot: PublicPilot): string {
  const market = getMarket(pilot.country_code);
  if (!market) return "/#quote";
  const city = findCityByName(market, pilot.city);
  return city ? `/${market.code}/${city.slug}#quote` : `/${market.code}#quote`;
}

export default function PilotDirectory({
  pilots,
  initialCountry = "",
  initialService = "",
  initialStatus = "all",
}: PilotDirectoryProps) {
  const [country, setCountry] = useState<MarketCode | "">(initialCountry);
  const [service, setService] = useState<ServiceSlug | "">(initialService);
  const [status, setStatus] = useState<StatusFilter>(initialStatus);

  const filtered = useMemo(() => {
    return pilots
      .filter((p) => !country || p.country_code === country)
      .filter((p) => !service || p.specialties?.includes(service))
      .filter((p) => {
        if (status === "pro") return Boolean(p.is_pro);
        if (status === "verified") return Boolean(p.is_verified);
        return true;
      })
      .sort((a, b) => Number(Boolean(b.is_pro)) - Number(Boolean(a.is_pro)));
  }, [pilots, country, service, status]);

  const hasFilters = Boolean(country || service || status !== "all");

  return (
    <div>
      <div className="card grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
        <div>
          <label htmlFor="filter-country" className="label">
            Country
          </label>
          <select
            id="filter-country"
            className="input"
            value={country}
            onChange={(e) => setCountry(e.target.value as MarketCode | "")}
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
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 text-sm text-slate-400">
        <p aria-live="polite">
          {filtered.length} pilot{filtered.length === 1 ? "" : "s"} found
        </p>
        {hasFilters && (
          <button
            type="button"
            className="prose-link min-h-[44px] sm:min-h-0"
            onClick={() => {
              setCountry("");
              setService("");
              setStatus("all");
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="card mt-5 p-8 text-center">
          <p className="text-lg font-semibold text-white">
            {pilots.length === 0
              ? "Founding Pilot spots are open"
              : "No pilots match these filters yet"}
          </p>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">
            Post a brief anyway and we will hand-match it to the nearest licensed pilots. If you
            fly commercially, claim a free Founding Pilot spot and be the first listed here.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href={country ? `/${country}#quote` : "/#quote"} className="btn-primary">
              Request quotes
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
              <li key={pilot.id} className="card flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold leading-snug text-white">
                      {pilot.business_name}
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-400">
                      {market?.flag} {pilot.city}
                      {market ? `, ${market.name}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {pilot.is_pro && (
                      <span className="badge border-amber-400/50 bg-amber-400/10 text-amber-200">
                        ★ Pro Verified
                      </span>
                    )}
                    {pilot.is_verified && (
                      <span className="badge border-emerald-500/40 bg-emerald-500/10 text-emerald-200">
                        ✓ Verified
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  <span className="badge border-brand-500/40 bg-brand-500/10 text-brand-200">
                    {market ? `${market.regulatorShort}: ` : ""}
                    {pilot.certification_level}
                  </span>
                  {pilot.has_commercial_insurance && (
                    <span className="badge border-slate-700 bg-slate-800 text-slate-300">
                      Insured
                    </span>
                  )}
                </div>

                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 text-slate-500">Travels</dt>
                    <dd className="text-slate-200">
                      Up to {pilot.travel_radius_km ?? 50} km from {pilot.city}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 text-slate-500">Drone gear</dt>
                    <dd className="text-slate-200">{pilot.drone_models || "On request"}</dd>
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

                <div className="mt-5 flex items-center gap-3">
                  <Link href={quoteHref(pilot)} className="btn-primary flex-1 !py-2.5">
                    Request Quote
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
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
