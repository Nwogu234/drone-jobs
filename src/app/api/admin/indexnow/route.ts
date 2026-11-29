import { NextResponse } from "next/server";
import { absoluteUrl } from "@/config/site";
import { isLordAdmin } from "@/lib/admin-auth";
import { pingIndexNow } from "@/lib/indexnow";

export const dynamic = "force-dynamic";

/**
 * Tells IndexNow search engines (Bing and others) that every page in the
 * sitemap is new or changed, so they re-crawl it quickly. Admin only.
 * The Worker AI also does this by itself whenever the sitemap changes.
 */
export async function POST() {
  if (!isLordAdmin()) {
    return NextResponse.redirect(absoluteUrl("/admin"), 303);
  }
  const { submitted, failed } = await pingIndexNow();
  const status = failed ? `failed-${failed}` : `sent-${submitted}`;
  return NextResponse.redirect(absoluteUrl(`/admin?indexnow=${status}`), 303);
}
