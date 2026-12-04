import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/config/kit";

/** Keep private areas out of search engines. Add any other private path here. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/account"] }],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
