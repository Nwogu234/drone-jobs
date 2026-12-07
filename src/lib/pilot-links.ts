import { findCityByName, getMarket } from "@/config/markets";

/** Where "Request a quote" on a pilot's card or profile goes: their city's page, else their country's. */
export function quoteHref(pilot: { country_code: string; city: string }): string {
  const market = getMarket(pilot.country_code);
  if (!market) return "/#quote";
  const city = findCityByName(market, pilot.city);
  return city ? `/${market.code}/${city.slug}#quote` : `/${market.code}#quote`;
}

export function profileHref(pilotId: string): string {
  return `/pilots/${pilotId}`;
}
