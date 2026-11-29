import { createHash } from "node:crypto";
import sitemap from "@/app/sitemap";
import { INDEXNOW_KEY } from "@/config/indexnow";
import { SITE, absoluteUrl } from "@/config/site";

/** Every page in the sitemap. */
export function sitemapUrls(): string[] {
  return sitemap().map((entry) => entry.url);
}

/** Short fingerprint of the sitemap, so a ping is only sent when pages changed. */
export function sitemapFingerprint(urls = sitemapUrls()): string {
  return createHash("sha256").update(urls.join("\n")).digest("hex").slice(0, 16);
}

/** Tells IndexNow search engines (Bing and others) that these pages are new or changed. */
export async function pingIndexNow(urls = sitemapUrls()): Promise<{ submitted: number; failed: number }> {
  const host = new URL(SITE.url).host;
  let submitted = 0;
  let failed = 0;
  // IndexNow accepts up to 10,000 URLs per request.
  for (let i = 0; i < urls.length; i += 10000) {
    const batch = urls.slice(i, i + 10000);
    try {
      const response = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: absoluteUrl(`/${INDEXNOW_KEY}.txt`), urlList: batch }),
        cache: "no-store",
      });
      if (response.ok) submitted += batch.length;
      else failed += batch.length;
    } catch {
      failed += batch.length;
    }
  }
  return { submitted, failed };
}
