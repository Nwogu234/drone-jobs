import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/config/kit";

type Entry = MetadataRoute.Sitemap[number];

/**
 * Every public page. Add each new page type here (services, towns, guides...).
 * No lastModified: stamping every page with the build time on each deploy
 * teaches Google to ignore the date. Add real edit dates only.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const entry = (path: string, priority: number, changeFrequency: Entry["changeFrequency"] = "weekly"): Entry => ({
    url: absoluteUrl(path),
    changeFrequency,
    priority,
  });
  return [entry("/", 1)];
}
