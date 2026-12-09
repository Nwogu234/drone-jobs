import type { MarketCode } from "./markets";

/** Slug of each market's "start a drone business" guide. Kept tiny so client components can import it. */
export const COUNTRY_BUSINESS_GUIDE_SLUGS: Record<MarketCode, string> = {
  ng: "start-a-drone-business-with-3-million-naira",
  uk: "start-a-drone-business-in-the-uk",
  ca: "start-a-drone-business-in-canada",
  au: "start-a-drone-business-in-australia",
  ie: "start-a-drone-business-in-ireland",
  de: "start-a-drone-business-in-germany",
  za: "start-a-drone-business-in-south-africa",
  ae: "start-a-drone-business-in-the-uae",
  us: "start-a-drone-business-in-the-us",
};
