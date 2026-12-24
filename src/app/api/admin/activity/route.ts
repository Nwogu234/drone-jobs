import { NextResponse } from "next/server";
import { CHANNELS, hasContactDetails } from "@/lib/activity";
import { requireAdmin } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function back(request: Request, query: string) {
  return NextResponse.redirect(new URL(`/admin/activity${query}`, request.url), 303);
}

/** Records a message sent on another website. The site cannot see it happen, so the log marks it as reported. */
export async function POST(request: Request) {
  const session = await requireAdmin("reportMessages");
  if (!session) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const text = (key: string, max: number) => {
    const value = form?.get(key);
    return typeof value === "string" ? value.trim().slice(0, max) : "";
  };

  const lead = text("lead", 60);
  const who = text("who", 120);
  const channel = text("channel", 40);
  const sentAt = text("sent_at", 20);
  const wording = text("wording", 4000);
  const approved = text("approved", 200);
  const link = text("link", 1000);
  const sent = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(sentAt) ? new Date(`${sentAt}Z`) : null;
  if (!lead || !who || !CHANNELS.includes(channel) || !wording || !approved || !sent || Number.isNaN(sent.getTime())) {
    return back(request, "?error=fields#record");
  }
  if (sent.getTime() > Date.now() + 5 * 60_000) return back(request, "?error=future#record");
  if (link && !/^https?:\/\//i.test(link)) return back(request, "?error=link#record");
  if (hasContactDetails(who) || hasContactDetails(lead)) return back(request, "?error=contact#record");

  const { error } = await getServiceClient()
    .from("activity_log")
    .insert({
      actor_type: session.role === "lord" ? "owner" : "admin",
      actor_id: session.userId,
      actor_name: session.role === "lord" ? "Owner" : session.name,
      action: "reported",
      item_type: "message",
      item_label: `${lead} · ${channel} · ${who}`,
      job_id: lead,
      changes: {
        sent_at: { after: sent.toISOString() },
        wording: { after: wording },
        approved_by: { after: approved },
        ...(link ? { link: { after: link } } : {}),
      },
    });
  if (error) {
    console.error("[activity] could not record a message", error.message);
    return back(request, "?error=save#record");
  }
  return back(request, "?done=recorded");
}
