import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";
import { whatsappDigits } from "@/lib/validation";
import { createMissingTemplates, inFreeWindow, logWhatsApp, sendText } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function back(request: Request, query: string) {
  return NextResponse.redirect(new URL(`/admin/whatsapp${query}`, request.url), 303);
}

/** WhatsApp admin: create the message templates on Meta, and reply to a person by hand. */
export async function POST(request: Request) {
  const session = await requireAdmin("dispatch");
  if (!session) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const action = String(form?.get("action") ?? "");

  if (action === "templates") {
    if (session.role !== "lord") return back(request, "?error=role");
    const { created, failed } = await createMissingTemplates();
    const query = new URLSearchParams();
    query.set("created", created.join(",") || "none");
    if (failed.length) query.set("failed", failed.map((f) => `${f.name}: ${f.error}`).join(" | ").slice(0, 600));
    return back(request, `?${query.toString()}`);
  }

  if (action === "reply") {
    const phone = whatsappDigits(String(form?.get("phone") ?? ""));
    const text = String(form?.get("text") ?? "").trim().slice(0, 2000);
    if (phone.length < 7 || !text) return back(request, "?error=reply");
    const supabase = getServiceClient();
    const { data } = await supabase.from("whatsapp_contacts").select("last_inbound_at, pilot_id").eq("phone", phone).maybeSingle();
    const contact = data as { last_inbound_at: string | null; pilot_id: string | null } | null;
    // Outside the 24 hours Meta only allows approved templates.
    if (!inFreeWindow(contact?.last_inbound_at)) return back(request, "?error=window");
    const outcome = await sendText(phone, text);
    await logWhatsApp(supabase, {
      phone,
      pilotId: contact?.pilot_id ?? null,
      direction: "out",
      kind: `person:${session.name}`.slice(0, 60),
      ok: outcome.ok,
      body: text,
      error: outcome.error,
    });
    return back(request, outcome.ok ? "?done=reply" : "?error=send");
  }

  return back(request, "?error=form");
}
