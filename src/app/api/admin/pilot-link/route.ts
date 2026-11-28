import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { issuePilotLink } from "@/lib/bids";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Cookie that carries a freshly made link back to /admin for two minutes. */
const ADMIN_PILOT_LINK_COOKIE = "dj_admin_pilot_link";

/**
 * Makes a new private automatic-bid link for a pilot, so the admin can send it
 * by WhatsApp while email delivery is limited. The pilot's older link stops working.
 */
export async function POST(request: Request) {
  const back = NextResponse.redirect(new URL("/admin#pilots", request.url), 303);
  if (!isAdminAuthenticated()) return back;
  const form = await request.formData().catch(() => null);
  const pilotId = String(form?.get("pilot_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(pilotId)) return back;
  try {
    const token = await issuePilotLink(getServiceClient(), pilotId);
    back.cookies.set(ADMIN_PILOT_LINK_COOKIE, `${pilotId}:${token}`, {
      path: "/admin",
      maxAge: 120,
      httpOnly: true,
      secure: true,
      sameSite: "strict",
    });
  } catch (error) {
    console.error("[admin] could not make pilot link", error);
  }
  return back;
}
