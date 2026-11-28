import type { MetadataRoute } from "next";
import { MARKET_LIST } from "@/config/markets";
import { SERVICE_SLUGS } from "@/config/services";
import { absoluteUrl } from "@/config/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified, changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/pilots"), lastModified, changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/join"), lastModified, changeFrequency: "monthly", priority: 0.7 },
  ];

  for (const market of MARKET_LIST) {
    entries.push({
      url: absoluteUrl(`/${market.code}`),
      lastModified,
      changeFrequency: "weekly",
      priority: 0.9,
    });
    for (const city of market.cities) {
      entries.push({
        url: absoluteUrl(`/${market.code}/${city.slug}`),
        lastModified,
        changeFrequency: "weekly",
        priority: 0.8,
      });
      for (const service of SERVICE_SLUGS) {
        entries.push({
          url: absoluteUrl(`/${market.code}/${city.slug}/${service}`),
          lastModified,
          changeFrequency: "weekly",
          priority: 0.7,
        });
      }
    }
  }

  return entries;
}
