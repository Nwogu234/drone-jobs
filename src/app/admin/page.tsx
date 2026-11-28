import type { Metadata } from "next";
import { getMarket } from "@/config/markets";
import { getService, urgencyLabel } from "@/config/services";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { can, getAdminSession, homePathFor, isAdminConfigured } from "@/lib/admin-auth";
import {
  briefReference,
  buildPilotWhatsAppMessage,
  buildWhatsAppLink,
  countryName,
  serviceName,
} from "@/lib/brief-text";
import { haversineKm } from "@/lib/geo";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import type { JobBrief, Pilot } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dispatch Dashboard",
  robots: { index: false, follow: false },
};

const LOGIN_ERRORS: Record<string, string> = {
  invalid: "That email or password is not correct.",
  unavailable: "Team sign-in is not available right now. Try again in a minute.",
  locked: "Too many attempts. Wait 15 minutes and try again.",
  config: "ADMIN_PASSWORD is not set on the server.",
};

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}

function LoginScreen({ error }: { error?: string }) {
  const configured = isAdminConfigured();
  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center py-16">
      <form method="post" action="/api/admin/login" className="card w-full max-w-sm p-6 sm:p-8">
        <p className="eyebrow">Admin</p>
        <h1 className="mt-2 text-2xl font-bold text-white">Dispatch dashboard</h1>
        <p className="mt-2 text-sm text-slate-400">
          Team members: sign in with your email and the password you were given. Owner: leave
          email empty and use the main admin password.
        </p>
        {!configured && (
          <p className="mt-4 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">
            Set the <code className="font-mono">ADMIN_PASSWORD</code> environment variable to
            enable this dashboard.
          </p>
        )}
        {error && LOGIN_ERRORS[error] && (
          <p role="alert" className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {LOGIN_ERRORS[error]}
          </p>
        )}
        <label htmlFor="admin-email" className="label mt-5">
          Email
        </label>
        <input
          id="admin-email"
          name="email"
          type="email"
          className="input"
          autoComplete="username"
          placeholder="Leave empty if you are the owner"
          disabled={!configured}
        />
        <label htmlFor="admin-password" className="label mt-4">
          Password
        </label>
        <input
          id="admin-password"
          name="password"
          type="password"
          className="input"
          autoComplete="current-password"
          required
          disabled={!configured}
        />
        <button type="submit" className="btn-primary mt-5 w-full" disabled={!configured}>
          Sign in
        </button>
      </form>
    </div>
  );
}

interface DashboardData {
  briefs: JobBrief[];
  pilots: Pilot[];
  loadError: string | null;
}

async function loadDashboard(): Promise<DashboardData> {
  try {
    const supabase = getServiceClient();
    const [briefsResult, pilotsResult] = await Promise.all([
      supabase.from("job_briefs").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("pilots").select("*").order("created_at", { ascending: false }).limit(1000),
    ]);
    const loadError = briefsResult.error?.message ?? pilotsResult.error?.message ?? null;
    return {
      briefs: (briefsResult.data ?? []) as JobBrief[],
      pilots: (pilotsResult.data ?? []) as Pilot[],
      loadError,
    };
  } catch (error) {
    const message =
      error instanceof ConfigError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Could not load data.";
    return { briefs: [], pilots: [], loadError: message };
  }
}

function BriefCard({ brief, pilotsById }: { brief: JobBrief; pilotsById: Map<string, Pilot> }) {
  const market = getMarket(brief.country_code);
  const service = getService(brief.service_slug);
  const matched = (brief.matched_pilot_ids ?? [])
    .map((pilotId) => pilotsById.get(pilotId))
    .filter((p): p is Pilot => Boolean(p));
  const missing = (brief.matched_pilot_ids?.length ?? 0) - matched.length;

  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-white">
            {brief.custom_title ?? service?.shortName ?? serviceName(brief.service_slug)} in {brief.job_location_query}
            {brief.custom_title && (
              <span className="badge ml-2 border-amber-400/50 bg-amber-400/10 align-middle text-amber-200">Custom</span>
            )}
          </h3>
          {brief.custom_title && (
            <p className="mt-0.5 text-sm text-amber-200/80">
              Described by the client in their own words.{" "}
              {service
                ? `Matched to our service: ${service.shortName}.`
                : "Not a listed service, so it was shared with every pilot in range."}
            </p>
          )}
          <p className="mt-0.5 text-sm text-slate-400">
            {market?.flag ?? "🌍"} {countryName(brief.country_code)} ·{" "}
            {urgencyLabel(brief.urgency)} · {formatDate(brief.created_at)} UTC ·{" "}
            <span className="readout text-xs text-slate-300">{briefReference(brief.id)}</span>
          </p>
        </div>
        <span
          className={`badge ${
            matched.length > 0
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-amber-400/50 bg-amber-400/10 text-amber-200"
          }`}
        >
          {market ? `${matched.length} matched` : "Outside our countries: hand-match"}
        </span>
      </div>

      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-500">Client</dt>
          <dd className="text-slate-100">{brief.client_name}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Contact</dt>
          <dd className="text-slate-100">
            <a href={`mailto:${brief.client_email}`} className="prose-link">
              {brief.client_email}
            </a>
            {brief.client_phone && (
              <>
                {" · "}
                <a href={`tel:${brief.client_phone}`} className="prose-link">
                  {brief.client_phone}
                </a>
              </>
            )}
          </dd>
        </div>
        {brief.project_details && (
          <div className="sm:col-span-2">
            <dt className="text-slate-500">Project details</dt>
            <dd className="whitespace-pre-line text-slate-200">{brief.project_details}</dd>
          </div>
        )}
      </dl>

      <div className="mt-5 border-t border-slate-800 pt-4">
        <p className="text-sm font-semibold text-white">Matched pilots</p>
        {matched.length === 0 ? (
          <p className="mt-2 text-sm text-slate-400">
            {market
              ? "No pilots were registered in this country when the brief came in. Recruit a pilot, then forward the brief by hand."
              : "This country is outside the launch markets, so nothing was matched automatically. Check whether a pilot in your network is nearby or willing to travel, then reply to the client."}
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {matched.map((pilot) => {
              const distanceKm =
                brief.latitude !== null && brief.longitude !== null
                  ? haversineKm({ latitude: brief.latitude, longitude: brief.longitude }, pilot)
                  : undefined;
              const message = buildPilotWhatsAppMessage(brief, pilot.contact_name, distanceKm);
              const whatsapp = buildWhatsAppLink(pilot.whatsapp_phone, message);
              const mailto = `mailto:${pilot.email}?subject=${encodeURIComponent(
                `New drone job lead: ${brief.custom_title ?? service?.shortName ?? brief.service_slug} in ${brief.job_location_query}`,
              )}&body=${encodeURIComponent(message)}`;
              return (
                <li
                  key={pilot.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="text-sm">
                    <p className="font-semibold text-white">
                      {pilot.business_name}
                      {pilot.is_pro && <span className="ml-2 text-xs text-amber-300">★ Pro</span>}
                    </p>
                    <p className="text-slate-400">
                      {pilot.contact_name} · {pilot.city}
                      {distanceKm !== undefined ? ` · ${Math.round(distanceKm)} km away` : ""} (radius {pilot.travel_radius_km ?? 50} km)
                    </p>
                    <p className="text-xs text-slate-500">
                      {pilot.certification_level} · {pilot.regulator_license_id}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {whatsapp ? (
                      <a
                        href={whatsapp}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn !bg-emerald-500 !px-4 !py-2 text-slate-950 hover:!bg-emerald-400"
                      >
                        WhatsApp brief
                      </a>
                    ) : (
                      <span className="badge border-slate-700 bg-slate-800 text-slate-400">
                        No WhatsApp number
                      </span>
                    )}
                    <a href={mailto} className="btn-secondary !px-4 !py-2">
                      Email
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {missing > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            {missing} matched pilot{missing === 1 ? " has" : "s have"} since been removed.
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {matched.length === 0 && (
            <form method="post" action="/api/admin/rescue">
              <input type="hidden" name="brief" value={brief.id} />
              <button type="submit" className="btn-amber !px-4 !py-2">
                Find pilots for this job
              </button>
            </form>
          )}
          <a href={`/admin/rescue/${brief.id}`} className="prose-link text-sm">
            {matched.length === 0 ? "See who was contacted" : "Find more pilots nearby"}
          </a>
        </div>
        {matched.length === 0 && (
          <p className="mt-2 text-xs text-slate-500">
            Check the job is real first. We then email drone businesses near it, with a link to claim a free profile and
            this job.
          </p>
        )}
      </div>
    </article>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams?: { error?: string; indexnow?: string };
}) {
  const session = await getAdminSession();
  if (!session) {
    return <LoginScreen error={searchParams?.error} />;
  }
  if (!can(session, "dispatch")) redirect(homePathFor(session.role));

  const { briefs, pilots, loadError } = await loadDashboard();
  const pilotsById = new Map(pilots.map((p) => [p.id, p]));
  const last7Days = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentBriefs = briefs.filter((b) => new Date(b.created_at).getTime() >= last7Days).length;
  const unmatched = briefs.filter((b) => (b.matched_pilot_ids?.length ?? 0) === 0).length;

  const stats = [
    { label: "Job briefs", value: briefs.length },
    { label: "Briefs, last 7 days", value: recentBriefs },
    { label: "Unmatched briefs", value: unmatched },
    { label: "Registered pilots", value: pilots.length },
  ];

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="dispatch" title="Dispatch dashboard" />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <a href="#briefs" className="btn-secondary !px-4 !py-2">
          Briefs
        </a>
        <a href="#pilots" className="btn-secondary !px-4 !py-2">
          Pilots
        </a>
        <a href="/admin/outreach" className="btn-secondary !px-4 !py-2">
          Pre-built profiles
        </a>
        <a href="/admin/disputes" className="btn-secondary !px-4 !py-2">
          Disputes
        </a>
        {can(session, "settings") && (
          <form method="post" action="/api/admin/indexnow">
            <button
              type="submit"
              className="btn-secondary !px-4 !py-2"
              title="Tell Bing and other search engines to re-crawl every page in the sitemap"
            >
              Ping search engines
            </button>
          </form>
        )}
      </div>

      {searchParams?.indexnow && (
        <p role="status" className="mt-6 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-200">
          {searchParams.indexnow.startsWith("sent-")
            ? `Search engines notified about ${searchParams.indexnow.slice(5)} pages.`
            : "Search engines were not notified. Try again in a few minutes."}
        </p>
      )}

      {loadError && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          Could not load data from Supabase: {loadError}
        </p>
      )}

      <dl className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="card p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {stat.label}
            </dt>
            <dd className="mt-1 text-3xl font-bold text-white">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <section id="briefs" className="mt-10 scroll-mt-24">
        <h2 className="section-title">Incoming job briefs</h2>
        <p className="mt-1 text-sm text-slate-400">
          Newest first. Use the WhatsApp button to send a pilot the brief in one tap.
        </p>
        {briefs.length === 0 ? (
          <p className="card mt-5 p-6 text-sm text-slate-400">No job briefs yet.</p>
        ) : (
          <div className="mt-5 space-y-5">
            {briefs.map((brief) => (
              <BriefCard key={brief.id} brief={brief} pilotsById={pilotsById} />
            ))}
          </div>
        )}
      </section>

      <section id="pilots" className="mt-12 scroll-mt-24">
        <h2 className="section-title">Registered pilots</h2>
        {pilots.length === 0 ? (
          <p className="card mt-5 p-6 text-sm text-slate-400">No pilots have registered yet.</p>
        ) : (
          <div className="card mt-5 overflow-x-auto">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Business</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Base</th>
                  <th className="px-4 py-3 font-semibold">Licence</th>
                  <th className="px-4 py-3 font-semibold">Services</th>
                  <th className="px-4 py-3 font-semibold">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {pilots.map((pilot) => {
                  const market = getMarket(pilot.country_code);
                  const whatsapp = buildWhatsAppLink(
                    pilot.whatsapp_phone,
                    `Hi ${pilot.contact_name.split(/\s+/)[0]}, this is the Hire a Drone dispatch team.`,
                  );
                  return (
                    <tr key={pilot.id} className="align-top">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">{pilot.business_name}</p>
                        <p className="mt-1 flex flex-wrap gap-1">
                          {pilot.is_verified && (
                            <span className="badge border-emerald-500/40 bg-emerald-500/10 text-emerald-200">
                              Verified
                            </span>
                          )}
                          {pilot.is_pro && (
                            <span className="badge border-amber-400/50 bg-amber-400/10 text-amber-200">
                              Pro
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        <p>{pilot.contact_name}</p>
                        <a href={`mailto:${pilot.email}`} className="prose-link block">
                          {pilot.email}
                        </a>
                        {whatsapp && (
                          <a
                            href={whatsapp}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="prose-link block"
                          >
                            WhatsApp {pilot.whatsapp_phone}
                          </a>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        <p>
                          {market?.flag} {pilot.city}
                        </p>
                        <p className="text-xs text-slate-500">
                          {pilot.postal_code} · {pilot.travel_radius_km ?? 50} km radius
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        <p>{pilot.certification_level}</p>
                        <p className="text-xs text-slate-500">{pilot.regulator_license_id}</p>
                        <p className="text-xs text-slate-500">
                          {pilot.has_commercial_insurance ? "Insured" : "Insurance not confirmed"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {(pilot.specialties ?? [])
                          .map((slug) => getService(slug)?.shortName ?? slug)
                          .join(", ")}
                        {pilot.drone_models && (
                          <p className="mt-1 text-xs text-slate-500">{pilot.drone_models}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-400">
                        {formatDate(pilot.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
