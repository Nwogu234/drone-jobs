import type { SupabaseClient } from "@supabase/supabase-js";
import { JOB_CALL_WHOLE_COUNTRY } from "@/config/job-calls";
import { getMarket } from "@/config/markets";
import {
  BRAVE_COUNTRIES,
  RADAR_COUNTRY_QUERIES,
  RADAR_PILOT_NEARBY_TOWNS,
  RADAR_SERVICE_WORDS,
  type WebSearchQuery,
} from "@/config/radar-web";
import type { ServiceSlug } from "@/config/services";
import { isTestName } from "@/config/test-data";
import { DEFAULT_TRAVEL_RADIUS_KM, haversineKm } from "@/lib/geo";
import type { Pilot } from "@/lib/types";

/**
 * Job Radar searches around the pilots we have. A new pilot's area is searched
 * from the next scan after they sign up, with nothing to set up.
 */
export type PilotArea = Pick<Pilot, "business_name" | "country_code" | "city" | "latitude" | "longitude" | "travel_radius_km" | "specialties">;

/** The searches for one pilot: their town, larger towns they reach, their country, and each service they list. */
export function searchesForPilot(pilot: PilotArea): { area: WebSearchQuery[]; services: WebSearchQuery[] } {
  const market = getMarket(pilot.country_code);
  // Search marks in a town's name would change the search.
  const town = pilot.city.replace(/[":()]/g, " ").replace(/\s+/g, " ").trim();
  if (!market || !town) return { area: [], services: [] };
  const iso = market.isoCode.toUpperCase();
  const country = BRAVE_COUNTRIES.includes(iso) ? iso : undefined;

  const wholeCountry = JOB_CALL_WHOLE_COUNTRY.includes(pilot.country_code);
  const nearby = market.cities
    .map((city) => ({ name: city.name, km: haversineKm(pilot, city) }))
    .filter((city) => city.name.toLowerCase() !== town.toLowerCase())
    .filter((city) => wholeCountry || city.km <= (pilot.travel_radius_km ?? DEFAULT_TRAVEL_RADIUS_KM))
    .sort((a, b) => a.km - b.km)
    .slice(0, wholeCountry ? undefined : RADAR_PILOT_NEARBY_TOWNS);

  // A pilot who covers the whole country gets service searches for all of it.
  const place = wholeCountry ? `"${market.name}"` : town;
  const services = (pilot.specialties ?? [])
    .map((slug) => RADAR_SERVICE_WORDS[slug as ServiceSlug])
    .filter(Boolean)
    .map((words) => ({ q: `site:facebook.com/groups drone ${words} needed ${place}`, country }));

  const area = [
    { q: `"drone pilot" needed ${town} ${market.name}`, country },
    { q: `site:facebook.com/groups drone needed ${town}`, country },
    ...nearby.map((city) => ({ q: `site:facebook.com/groups drone needed ${city.name}`, country })),
    { q: `"drone pilot" needed "${market.name}"`, country },
    { q: `site:facebook.com/groups drone needed "${market.name}"`, country },
    ...(RADAR_COUNTRY_QUERIES[pilot.country_code] ?? []),
  ];
  return { area, services };
}

/** Every pilot's searches, each one once: all the areas first, then the services. */
export function pilotSearches(pilots: PilotArea[]): WebSearchQuery[] {
  const each = pilots.filter((pilot) => !isTestName(pilot.business_name)).map(searchesForPilot);
  const byText = new Map<string, WebSearchQuery>();
  for (const query of [...each.flatMap((s) => s.area), ...each.flatMap((s) => s.services)]) {
    if (!byText.has(query.q)) byText.set(query.q, query);
  }
  return Array.from(byText.values());
}

export async function loadPilotSearches(supabase: SupabaseClient): Promise<WebSearchQuery[]> {
  const { data, error } = await supabase
    .from("pilots")
    .select("business_name, country_code, city, latitude, longitude, travel_radius_km, specialties")
    .eq("is_verified", true)
    .is("suspended_at", null)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(error.message);
  return pilotSearches(data as PilotArea[]);
}

/**
 * The next searches to run: never-run ones first (a new pilot), then the ones
 * left longest. Nothing runs twice in a day. `ran` is search text -> day.
 */
export function pickPilotSearches(all: WebSearchQuery[], ran: Record<string, string>, today: string, max: number): WebSearchQuery[] {
  return all
    .filter(({ q }) => ran[q] !== today)
    .sort((a, b) => (ran[a.q] ?? "").localeCompare(ran[b.q] ?? ""))
    .slice(0, Math.max(0, max));
}
