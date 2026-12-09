import { NextResponse } from "next/server";
import { closePilot, eraseClient, type AccountRequest } from "@/lib/account-settings";
import { requireAdmin } from "@/lib/admin-auth";
import { accountClosedEmail, sendEmail } from "@/lib/email";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function back(request: Request, query: string) {
  return NextResponse.redirect(new URL(`/admin/settings${query}#closures`, request.url), 303);
}

/**
 * The owner approves or turns down a close-my-account request. Approving
 * cannot be undone, so only the Lord admin can do it.
 */
export async function POST(request: Request) {
  const session = await requireAdmin("settings");
  if (!session) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const id = form?.get("id");
  const action = form?.get("action");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return back(request, "?error=form");

  const supabase = getServiceClient();
  const { data, error } = await supabase.from("account_requests").select("*").eq("id", id).maybeSingle();
  if (error || !data) return back(request, "?error=missing");
  const req = data as AccountRequest;
  if (req.status !== "open") return back(request, "?error=handled");

  if (action === "decline") {
    const { error: updateError } = await supabase
      .from("account_requests")
      .update({ status: "cancelled", done_at: new Date().toISOString(), done_by: session.name })
      .eq("id", id);
    return back(request, updateError ? "?error=save" : "?done=declined");
  }
  if (action !== "approve") return back(request, "?error=form");

  const result = req.account_type === "client" ? await eraseClient(supabase, req.account_id) : await closePilot(supabase, req.account_id);
  if (!result.ok) {
    console.error("[account-requests] closure failed", req.id, result.error);
    return back(request, "?error=close");
  }
  await supabase
    .from("account_requests")
    .update({ status: "done", done_at: new Date().toISOString(), done_by: session.name })
    .eq("id", id);
  await sendEmail(accountClosedEmail(req.email, req.name, req.account_type)).catch(() => null);
  return back(request, "?done=closed");
}
