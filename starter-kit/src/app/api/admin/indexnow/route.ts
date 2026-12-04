import { NextResponse } from "next/server";
import { absoluteUrl } from "@/config/kit";
import { requireAdmin } from "@/lib/admin-auth";
import { pingIndexNow } from "@/lib/indexnow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Owner button: tells Bing and other IndexNow engines every sitemap page is new or changed. Press after each big release. */
export async function POST() {
  if (!(await requireAdmin("settings"))) return NextResponse.redirect(absoluteUrl("/admin"), 303);
  const { submitted, failed } = await pingIndexNow();
  return NextResponse.redirect(absoluteUrl(`/admin?indexnow=${failed ? `failed-${failed}` : `sent-${submitted}`}`), 303);
}
