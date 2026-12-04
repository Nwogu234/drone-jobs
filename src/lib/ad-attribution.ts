import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanString } from "@/lib/validation";

/**
 * Saves which ad brought a quote request (campaign, ad group, keyword, click id).
 * The browser sends these from the ad's link; nothing is read from the
 * visitor's device. Lets the Google Ads script count real job requests per
 * keyword, including visitors who rejected cookies.
 *
 * Needs supabase/google-ads-2026-12-04.sql. If that has not been run yet, or
 * anything else goes wrong, the request still goes through.
 */
export async function recordAdAttribution(
  supabase: SupabaseClient,
  briefId: string,
  raw: unknown,
  isTest: boolean,
): Promise<void> {
  if (!raw || typeof raw !== "object") return;
  const ad = raw as Record<string, unknown>;
  const row = {
    brief_id: briefId,
    gclid: cleanString(ad.gclid, 200) || null,
    source: cleanString(ad.source, 40).toLowerCase() || null,
    medium: cleanString(ad.medium, 40).toLowerCase() || null,
    campaign: cleanString(ad.campaign, 120) || null,
    ad_group: cleanString(ad.adGroup, 120) || null,
    keyword: cleanString(ad.keyword, 120).toLowerCase() || null,
    landing_path: cleanString(ad.landing, 200) || null,
    is_test: isTest,
  };
  if (!row.gclid && row.medium !== "cpc" && row.medium !== "paid") return;
  try {
    const { error } = await supabase.from("ad_attributions").insert(row);
    if (error) console.error("[ads] could not save ad attribution", error.message);
  } catch (error) {
    console.error("[ads] could not save ad attribution", error);
  }
}
