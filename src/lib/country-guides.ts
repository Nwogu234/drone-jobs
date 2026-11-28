import type { City, Market } from "@/config/markets";

/** Static guide pages that every launch country has. */
export const COUNTRY_GUIDE_SLUGS = ["drone-regulations", "drone-service-prices", "drone-pilot-jobs"] as const;

export function regulationsPath(market: Market): string {
  return `/${market.code}/drone-regulations`;
}

export function pricesPath(market: Market): string {
  return `/${market.code}/drone-service-prices`;
}

export function pilotJobsPath(market: Market, city?: City): string {
  return city ? `/${market.code}/${city.slug}/drone-pilot-jobs` : `/${market.code}/drone-pilot-jobs`;
}

/** Links shown at the foot of every landing page in a country. */
export function countryGuideLinks(market: Market, city?: City): { href: string; label: string }[] {
  return [
    { href: regulationsPath(market), label: `Drone laws in ${market.nameInSentence}` },
    { href: pricesPath(market), label: `Drone service prices in ${market.nameInSentence}` },
    { href: pilotJobsPath(market, city), label: `Drone pilot jobs in ${city ? city.name : market.nameInSentence}` },
    { href: "/guides", label: "Guides for hiring a drone pilot" },
  ];
}
