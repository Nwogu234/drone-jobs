import sitemap from "@/app/sitemap";
import { SITE, absoluteUrl } from "@/config/kit";

/**
 * Tells Bing, Yandex and the other IndexNow search engines that pages are new
 * or changed, so they crawl them within hours. Google does not use IndexNow:
 * submit the sitemap in Google Search Console once instead.
 * Env: INDEXNOW_KEY (any 32 letters/numbers). It is public by design and served at /indexnow-key.txt.
 */
export function indexNowKey(): string | null {
  const key = process.env.INDEXNOW_KEY;
  return key && /^[A-Za-z0-9-]{8,128}$/.test(key) ? key : null;
}

export async function pingIndexNow(urls = sitemap().map((e) => e.url)): Promise<{ submitted: number; failed: number }> {
  const key = indexNowKey();
  if (!key) return { submitted: 0, failed: urls.length };
  const host = new URL(SITE.url).host;
  let submitted = 0;
  let failed = 0;
  for (let i = 0; i < urls.length; i += 10000) {
    const batch = urls.slice(i, i + 10000);
    try {
      const response = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host, key, keyLocation: absoluteUrl("/indexnow-key.txt"), urlList: batch }),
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
