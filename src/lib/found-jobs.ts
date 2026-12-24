import type { SupabaseClient } from "@supabase/supabase-js";
import { anyCountryName } from "@/config/countries";
import { getMarket } from "@/config/markets";
import { DEFAULT_TRAVEL_RADIUS_KM, geocode, geocodeAnywhere, haversineKm, type GeoPoint } from "@/lib/geo";

/**
 * Jobs found in public posts, before anyone agreed to anything. One-off jobs
 * and full-time vacancies live in separate tables: quotes and credits read only
 * job_briefs, so nothing here can cost a pilot credits or reach the public site.
 * One-off jobs can reach pilots by email, through src/lib/job-calls.ts only.
 * Tables: supabase/found-jobs-2026-12-24.sql.
 */
export type Track = "one_off" | "full_time";

export const TRACKS: Record<
  Track,
  { table: "pending_client_jobs" | "vacancies"; label: string; who: string; what: string; yes: string; proof: string; yesAt: string }
> = {
  one_off: {
    table: "pending_client_jobs",
    label: "One-off jobs",
    who: "poster_name",
    what: "needed",
    yes: "agreed",
    proof: "agreed_proof",
    yesAt: "agreed_at",
  },
  full_time: {
    table: "vacancies",
    label: "Full-time vacancies",
    who: "employer_name",
    what: "role",
    yes: "authorised",
    proof: "authority_proof",
    yesAt: "authority_at",
  },
};

export const JOB_STATUSES: Record<Track, Record<string, string>> = {
  one_off: {
    awaiting_consent: "Found, poster not asked yet",
    contacted: "Poster asked, waiting",
    agreed: "Poster said yes",
    declined: "Poster said no",
    date_passed: "Date has passed",
    filled: "Filled",
    closed: "Closed",
  },
  full_time: {
    found: "Found, employer not asked yet",
    contacted: "Employer asked, waiting",
    authorised: "Employer authorised us in writing",
    declined: "Employer said no",
    filled: "Filled",
    closed: "Closed",
  },
};

export const OPEN_STATUSES: Record<Track, string[]> = {
  one_off: ["awaiting_consent", "contacted", "agreed"],
  full_time: ["found", "contacted", "authorised"],
};

export const MATCH_STATUSES: Record<string, string> = {
  shortlisted: "Shortlisted",
  asked: "Pilot asked",
  interested: "Pilot interested",
  agreed: "Agreed to be put forward",
  sent: "Profile sent to the poster",
  declined: "Pilot said no",
};
/** Only a pilot who claimed their profile can agree or be sent. The database refuses it too. */
export const CLAIMED_ONLY = ["agreed", "sent"];

export interface FoundJob {
  lead_id: string;
  who: string;
  what: string;
  platform: string | null;
  place: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  posted_on: string | null;
  timing: string | null;
  requirements: string | null;
  pay: string | null;
  post_url: string | null;
  status: string;
  proof: string | null;
}

export function toFoundJob(track: Track, row: Record<string, unknown>): FoundJob {
  const t = TRACKS[track];
  const text = (key: string) => (typeof row[key] === "string" ? (row[key] as string) : null);
  const number = (key: string) => (typeof row[key] === "number" ? (row[key] as number) : null);
  return {
    lead_id: String(row.lead_id),
    who: text(t.who) ?? "",
    what: text(t.what) ?? "",
    platform: text("platform"),
    place: text("place"),
    country: text("country"),
    latitude: number("latitude"),
    longitude: number("longitude"),
    posted_on: text("posted_on"),
    timing: text("timing"),
    requirements: text("requirements"),
    pay: text("pay"),
    post_url: text("post_url"),
    status: String(row.status),
    proof: text(t.proof),
  };
}

/** A pilot who could be asked: a claimed profile, or a private draft nobody has claimed yet. */
export interface Candidate extends GeoPoint {
  kind: "pilot" | "prospect";
  id: string;
  name: string;
  city: string | null;
  specialties: string[];
  radiusKm: number;
  source: string | null;
}

export async function loadCandidates(supabase: SupabaseClient): Promise<Candidate[]> {
  const [pilots, prospects] = await Promise.all([
    supabase
      .from("pilots")
      .select("id, business_name, city, latitude, longitude, specialties, travel_radius_km")
      .eq("is_verified", true)
      .is("suspended_at", null)
      .limit(1000),
    supabase
      .from("prospects")
      .select("id, business_name, city, latitude, longitude, specialties, sources")
      .is("claimed_pilot_id", null)
      .not("latitude", "is", null)
      .limit(1000),
  ]);
  if (pilots.error) throw new Error(pilots.error.message);
  if (prospects.error) throw new Error(prospects.error.message);
  return [
    ...pilots.data
      .filter((p) => !String(p.business_name).trim().toUpperCase().startsWith("TEST MANUS"))
      .map((p) => ({
        kind: "pilot" as const,
        id: p.id as string,
        name: p.business_name as string,
        city: p.city as string | null,
        latitude: p.latitude as number,
        longitude: p.longitude as number,
        specialties: (p.specialties ?? []) as string[],
        radiusKm: (p.travel_radius_km as number | null) ?? DEFAULT_TRAVEL_RADIUS_KM,
        source: null,
      })),
    ...prospects.data.map((p) => ({
      kind: "prospect" as const,
      id: p.id as string,
      name: p.business_name as string,
      city: p.city as string | null,
      latitude: p.latitude as number,
      longitude: p.longitude as number,
      specialties: (p.specialties ?? []) as string[],
      radiusKm: DEFAULT_TRAVEL_RADIUS_KM,
      source: ((p.sources ?? []) as string[])[0] ?? null,
    })),
  ];
}

/** Pilots whose travel distance reaches the job. Claimed profiles first, then the nearest. */
export function nearbyCandidates(job: Pick<FoundJob, "latitude" | "longitude">, all: Candidate[], limit = 8) {
  if (job.latitude === null || job.longitude === null) return [];
  const at = { latitude: job.latitude, longitude: job.longitude };
  return all
    .map((candidate) => ({ candidate, distanceKm: Math.round(haversineKm(at, candidate)) }))
    .filter(({ candidate, distanceKm }) => distanceKm <= candidate.radiusKm)
    .sort((a, b) => Number(b.candidate.kind === "pilot") - Number(a.candidate.kind === "pilot") || a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

/** Map position of a place in a known country. Null when it cannot be found: never a guess. */
export async function findPlace(place: string, countryCode: string): Promise<GeoPoint | null> {
  if (!place || !countryCode) return null;
  const market = getMarket(countryCode);
  const hit = market ? await geocode(market.code, place) : await geocodeAnywhere(place, countryCode);
  return hit ? { latitude: hit.latitude, longitude: hit.longitude } : null;
}

/** Older rows hold a country's name, newer ones its code. */
export function countryLabel(value: string | null): string | null {
  if (!value) return null;
  return /^[a-z]{2}$/.test(value) ? (getMarket(value)?.name ?? anyCountryName(value)) : value;
}
