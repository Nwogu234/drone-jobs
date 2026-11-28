import { NextResponse } from "next/server";
import sitemap from "@/app/sitemap";
import { INDEXNOW_KEY } from "@/config/indexnow";
import { SITE, absoluteUrl } from "@/config/site";
import { isAdminAuthenticated } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

/**
 * Tells IndexNow search engines (Bing and others) that every page in the
 * sitemap is new or changed, so they re-crawl it quickly. Admin only.
 */
export async function POST() {
  if (!isAdminAuthenticated()) {
    return NextResponse.redirect(absoluteUrl("/admin"), 303);
  }
  const host = new URL(SITE.url).host;
  const urls = sitemap().map((entry) => entry.url);
  let submitted = 0;
  let failed = 0;
  // IndexNow accepts up to 10,000 URLs per request.
  for (let i = 0; i < urls.length; i += 10000) {
    const batch = urls.slice(i, i + 10000);
    try {
      const response = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host,
          key: INDEXNOW_KEY,
          keyLocation: absoluteUrl(`/${INDEXNOW_KEY}.txt`),
          urlList: batch,
        }),
        cache: "no-store",
      });
      if (response.ok) submitted += batch.length;
      else failed += batch.length;
    } catch {
      failed += batch.length;
    }
  }
  const status = failed ? `failed-${failed}` : `sent-${submitted}`;
  return NextResponse.redirect(absoluteUrl(`/admin?indexnow=${status}`), 303);
}
