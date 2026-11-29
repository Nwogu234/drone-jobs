import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Hides a pilot (fake or missing licence or insurance) or shows them again.
 * A hidden pilot is left out of the public directory, job matching and automatic bids.
 * Dispute suspensions use suspended_at as well; this only flips is_verified.
 */
export async function POST(request: Request) {
  const back = NextResponse.redirect(new URL("/admin#pilots", request.url), 303);
  if (!isAdminAuthenticated()) return back;
  const form = await request.formData().catch(() => null);
  const pilotId = String(form?.get("pilot_id") ?? "");
  const visible = String(form?.get("visible") ?? "") === "1";
  if (!/^[0-9a-f-]{36}$/i.test(pilotId)) return back;
  let query = getServiceClient().from("pilots").update({ is_verified: visible }).eq("id", pilotId);
  // A pilot suspended for dispute strikes stays hidden until the suspension is lifted in the Dispute Lab.
  if (visible) query = query.is("suspended_at", null);
  const { error } = await query;
  if (error) console.error("[admin] could not change pilot visibility", error);
  return back;
}
