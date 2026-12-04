import type { MetadataRoute } from "next";
import { GUIDES } from "@/config/guides";
import { MARKET_LIST, allPlaces } from "@/config/markets";
import { SERVICE_SLUGS } from "@/config/services";
import { absoluteUrl } from "@/config/site";
import { pilotJobsPath, pricesPath, regulationsPath } from "@/lib/country-guides";
import { hasServicePage } from "@/lib/seo";

type Entry = MetadataRoute.Sitemap[number];

export default function sitemap(): MetadataRoute.Sitemap {
  const entry = (path: string, priority: number, changeFrequency: Entry["changeFrequency"] = "weekly"): Entry => ({
    url: absoluteUrl(path),
    // No lastModified: stamping every page with the build time on each deploy
    // teaches Google to ignore the date, so it is left out until pages carry real edit dates.
    changeFrequency,
    priority,
  });

  const entries: MetadataRoute.Sitemap = [
    entry("/", 1),
    entry("/pilots", 0.8, "daily"),
    entry("/join", 0.7, "monthly"),
    entry("/join/worldwide", 0.5, "monthly"),
    entry("/services", 0.8),
    entry("/guides", 0.7),
    entry("/dispute-lab", 0.5, "monthly"),
    entry("/dispute-lab/cases", 0.5),
    entry("/terms", 0.2, "yearly"),
    entry("/privacy", 0.2, "yearly"),
    ...SERVICE_SLUGS.map((service) => entry(`/services/${service}`, 0.8)),
    ...GUIDES.map((guide) => entry(`/guides/${guide.slug}`, 0.6, "monthly")),
  ];

  for (const market of MARKET_LIST) {
    entries.push(entry(`/${market.code}`, 0.9));
    for (const service of SERVICE_SLUGS) entries.push(entry(`/${market.code}/${service}`, 0.8));
    entries.push(entry(regulationsPath(market), 0.6, "monthly"));
    entries.push(entry(pricesPath(market), 0.6, "monthly"));
    entries.push(entry(pilotJobsPath(market), 0.7));
    for (const city of allPlaces(market)) {
      entries.push(entry(`/${market.code}/${city.slug}`, 0.8));
      entries.push(entry(pilotJobsPath(market, city), 0.5));
      for (const service of SERVICE_SLUGS.filter((s) => hasServicePage(city, s))) {
        entries.push(entry(`/${market.code}/${city.slug}/${service}`, 0.7));
      }
    }
  }

  return entries;
}
