"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { City, Market } from "@/config/markets";
import { haversineKm } from "@/lib/geo";

interface Outline {
  /** [minLon, minLat, maxLon, maxLat] of the drawn landmass. */
  bbox: [number, number, number, number];
  /** [lon, lat] of a point on the main landmass. */
  centre?: [number, number];
  w: number;
  h: number;
  d: string;
}

interface DispatchConsoleProps {
  /** Launch market, or undefined when the visitor chose another country. */
  market?: Market;
  /** ISO alpha-2 code and name of a country outside the launch markets. */
  otherCode?: string;
  otherName?: string;
  /** Job site as typed in the quote form. */
  location?: string;
  /** The job site once the form has found it on the map. */
  pin?: { label: string; latitude: number; longitude: number };
  /** Readouts shown under the map. */
  readouts: { label: string; value: string }[];
}

const KM_PER_DEGREE = 111.32;
const MATCH_RADIUS_KM = 50;
const PAD = 22;
/** Slug of a job site that is a checked location, not one of the configured cities. */
const PIN_SLUG = "__site";

function formatCoord(value: number, positive: string, negative: string): string {
  return `${Math.abs(value).toFixed(4)}° ${value >= 0 ? positive : negative}`;
}

function nearestCities(site: City, cities: City[], count: number): City[] {
  const k = Math.cos((site.latitude * Math.PI) / 180);
  return cities
    .filter((c) => c.slug !== site.slug)
    .map((c) => ({
      c,
      d: (c.latitude - site.latitude) ** 2 + ((c.longitude - site.longitude) * k) ** 2,
    }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((x) => x.c);
}

/**
 * The hero "dispatch desk": the visitor's country, their job site and the
 * route a brief takes. It is an illustration of how matching works, drawn from
 * the real city coordinates, and says so in its caption.
 */
export default function DispatchConsole({
  market,
  otherCode,
  otherName,
  location,
  pin,
  readouts,
}: DispatchConsoleProps) {
  const iso = (market ? market.isoCode : (otherCode ?? "")).toLowerCase();
  const countryName = market ? market.name : (otherName ?? "");

  const frameRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [outline, setOutline] = useState<{ iso: string; data: Outline } | null>(null);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!iso) return;
    let cancelled = false;
    fetch(`/maps/${iso}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Outline>) : null))
      .then((data) => {
        if (!cancelled && data) setOutline({ iso, data });
      })
      .catch(() => {
        // The console still works without an outline.
      });
    return () => {
      cancelled = true;
    };
  }, [iso]);

  const data = outline && outline.iso === iso ? outline.data : null;

  // The job site: the checked location, else the configured city named in the
  // form, else the market's first city.
  const site = useMemo<City | undefined>(() => {
    if (pin && data) {
      const [minLon, minLat, maxLon, maxLat] = data.bbox;
      const onMap =
        pin.longitude >= minLon && pin.longitude <= maxLon && pin.latitude >= minLat && pin.latitude <= maxLat;
      if (onMap) {
        return {
          slug: PIN_SLUG,
          name: pin.label.split(",")[0].trim() || pin.label,
          latitude: pin.latitude,
          longitude: pin.longitude,
        };
      }
    }
    if (!market) return undefined;
    const typed = (location ?? "").trim().toLowerCase();
    const named = typed
      ? market.cities.find((c) => typed === c.name.toLowerCase() || typed.includes(c.name.toLowerCase()))
      : undefined;
    return named ?? market.cities[0];
  }, [market, location, pin, data]);

  const linked = useMemo(
    () => (market && site ? nearestCities(site, market.cities, 3) : []),
    [market, site],
  );

  const view = useMemo(() => {
    if (!data || !size || size.width < 40 || size.height < 40) return null;
    const scale = Math.min((size.width - PAD * 2) / data.w, (size.height - PAD * 2) / data.h);
    const offsetX = (size.width - data.w * scale) / 2;
    const offsetY = (size.height - data.h * scale) / 2;
    const [minLon, minLat, maxLon, maxLat] = data.bbox;
    const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
    const unitsPerDegree = data.h / Math.max(maxLat - minLat, 0.01);
    const point = (latitude: number, longitude: number) => ({
      x: offsetX + (longitude - minLon) * k * unitsPerDegree * scale,
      y: offsetY + (maxLat - latitude) * unitsPerDegree * scale,
    });
    const pxPerKm = (unitsPerDegree * scale) / KM_PER_DEGREE;
    return { scale, offsetX, offsetY, point, pxPerKm, minLon, minLat, maxLon, maxLat };
  }, [data, size]);

  const sitePoint = useMemo(() => {
    if (!view) return null;
    if (site) return view.point(site.latitude, site.longitude);
    if (data?.centre) return view.point(data.centre[1], data.centre[0]);
    return view.point((view.minLat + view.maxLat) / 2, (view.minLon + view.maxLon) / 2);
  }, [view, site, data]);

  const radiusPx = view ? Math.max(view.pxPerKm * MATCH_RADIUS_KM, 16) : 0;
  const siteLabel = site ? site.name : countryName;
  const coordText = site
    ? `${formatCoord(site.latitude, "N", "S")}  ${formatCoord(site.longitude, "E", "W")}`
    : "Site set when you send";

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/70">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-2.5">
        <p className="readout flex items-center gap-2 text-[11px] font-semibold text-slate-300">
          <span className="dj-blink h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
          Dispatch desk · {countryName}
        </p>
        <p className="readout hidden text-[11px] text-slate-500 sm:block">{coordText}</p>
      </div>

      <div ref={frameRef} className="relative h-64 sm:h-72 lg:h-80">
        <div className="chart-grid pointer-events-none absolute inset-0" aria-hidden="true" />
        {view && sitePoint && data && size && (
          <svg
            key={iso}
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${size.width} ${size.height}`}
            className="dj-rise absolute inset-0"
            role="img"
            aria-label={
              market
                ? `Map of ${countryName} showing a job site in ${siteLabel} and the nearest covered cities`
                : `Map of ${countryName}`
            }
          >
            <path
              d={data.d}
              transform={`translate(${view.offsetX} ${view.offsetY}) scale(${view.scale})`}
              fill="rgba(8, 145, 178, 0.10)"
              stroke="rgba(34, 211, 238, 0.55)"
              strokeWidth={1}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />

            {/* Covered cities. */}
            {market?.cities.map((c) => {
              if (site && c.slug === site.slug) return null;
              const p = view.point(c.latitude, c.longitude);
              const isLinked = linked.some((l) => l.slug === c.slug);
              return (
                <circle
                  key={c.slug}
                  cx={p.x}
                  cy={p.y}
                  r={isLinked ? 3 : 2}
                  fill={isLinked ? "#fbbf24" : "#64748b"}
                />
              );
            })}

            {/* Route of the brief to the nearest covered cities. */}
            {linked.map((c) => {
              const p = view.point(c.latitude, c.longitude);
              return (
                <line
                  key={`${site?.slug}-${c.slug}`}
                  x1={sitePoint.x}
                  y1={sitePoint.y}
                  x2={p.x}
                  y2={p.y}
                  stroke="rgba(251, 191, 36, 0.7)"
                  strokeWidth={1}
                  strokeDasharray="3 5"
                  className="dj-dash"
                />
              );
            })}

            {/* Job site. */}
            <circle
              cx={sitePoint.x}
              cy={sitePoint.y}
              r={radiusPx}
              fill="rgba(34, 211, 238, 0.06)"
              stroke="rgba(34, 211, 238, 0.45)"
              strokeWidth={1}
              strokeDasharray="2 4"
            />
            <circle
              cx={sitePoint.x}
              cy={sitePoint.y}
              r={Math.max(radiusPx * 1.9, 34)}
              fill="none"
              stroke="#22d3ee"
              strokeWidth={1.5}
              className="dj-ping"
            />
            <circle cx={sitePoint.x} cy={sitePoint.y} r={4.5} fill="#22d3ee" />
            <circle cx={sitePoint.x} cy={sitePoint.y} r={1.6} fill="#020617" />
            <text
              x={sitePoint.x + (sitePoint.x > size.width * 0.66 ? -10 : 10)}
              y={sitePoint.y - 9}
              textAnchor={sitePoint.x > size.width * 0.66 ? "end" : "start"}
              className="fill-white font-mono text-[11px] font-semibold"
            >
              {siteLabel}
            </text>
          </svg>
        )}
        {/* Nearest cover, listed in the corner away from the job site. */}
        {view && sitePoint && size && site && linked.length > 0 && (
          <div
            className={`pointer-events-none absolute hidden rounded-lg border border-slate-800 bg-slate-950/85 px-3 py-2 sm:block ${
              sitePoint.x > size.width / 2 ? "left-3" : "right-3"
            } ${sitePoint.y > size.height / 2 ? "top-3" : "bottom-3"}`}
          >
            <p className="readout-label">Nearest cities</p>
            <ul className="mt-1 space-y-0.5">
              {linked.map((c) => (
                <li key={c.slug} className="flex items-baseline justify-between gap-4 text-xs text-slate-200">
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                    {c.name}
                  </span>
                  <span className="readout normal-case text-slate-400">
                    {Math.round(haversineKm(site, c))} km
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* On phones the nearest cover is listed under the map, not on top of it. */}
      {site && linked.length > 0 && (
        <p className="border-t border-slate-800 px-4 py-2.5 text-xs leading-relaxed text-slate-300 sm:hidden">
          <span className="text-slate-500">Nearest cities: </span>
          {linked.map((c) => `${c.name} ${Math.round(haversineKm(site, c))} km`).join(" · ")}
        </p>
      )}
      <p className="border-t border-slate-800 px-4 py-2.5 text-xs leading-relaxed text-slate-400">
        {market ? (
          <>
            How it works: your brief goes to licensed pilots whose range covers{" "}
            <span className="text-slate-200">{siteLabel}</span>. If none do, the nearest pilots
            get it.
          </>
        ) : (
          <>
            No automatic matching in {countryName} yet. We check our network by hand for a pilot
            who is nearby or can travel.
          </>
        )}
      </p>

      <dl className="grid grid-cols-1 divide-y divide-slate-800 border-t border-slate-800 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {readouts.map((item) => (
          <div key={item.label} className="px-4 py-3">
            <dt className="readout-label">{item.label}</dt>
            <dd className="mt-1 text-sm font-semibold text-white">{item.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
