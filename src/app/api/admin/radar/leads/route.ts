import { NextResponse } from "next/server";
import { can, requireAdmin } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Action = "claim" | "posted" | "skip" | "reopen" | "assign" | "draft" | "followup_none" | "followup_answered";

/** Update one radar lead: claim it, mark it posted or skipped, edit the draft, or assign it. */
export async function PATCH(request: Request) {
  const session = await requireAdmin("radar");
  if (!session) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    id?: string;
    action?: Action;
    replyUrl?: string;
    draft?: string;
    assignTo?: string | null;
  } | null;
  if (!body?.id || !/^[0-9a-f-]{36}$/i.test(body.id) || !body.action) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const supabase = getServiceClient();
  const { data: lead } = await supabase
    .from("radar_leads")
    .select("*")
    .eq("id", body.id)
    .maybeSingle();
  if (!lead) return NextResponse.json({ error: "That post is gone." }, { status: 404 });

  const me = session.userId ?? "lord";
  const manager = can(session, "manageWorkers");
  const mineOrFree = !lead.assigned_to || lead.assigned_to === session.userId;
  if (!manager && !mineOrFree) {
    return NextResponse.json({ error: "This post is assigned to someone else." }, { status: 403 });
  }

  const now = new Date().toISOString();
  let update: Record<string, unknown>;
  switch (body.action) {
    case "claim":
      update = session.userId && !lead.assigned_to ? { assigned_to: session.userId } : {};
      break;
    case "posted": {
      const replyUrl = typeof body.replyUrl === "string" && /^https?:\/\//.test(body.replyUrl.trim())
        ? body.replyUrl.trim().slice(0, 1000)
        : null;
      update = { status: "posted", handled_by: me, handled_at: now, reply_url: replyUrl };
      if (session.userId && !lead.assigned_to) update.assigned_to = session.userId;
      break;
    }
    case "skip":
      update = { status: "skipped", handled_by: me, handled_at: now };
      break;
    case "reopen":
      if (!manager && lead.handled_by !== me) {
        return NextResponse.json({ error: "Ask a manager to reopen this one." }, { status: 403 });
      }
      update = { status: "new", handled_by: null, handled_at: null, reply_url: null };
      break;
    case "draft":
      if (typeof body.draft !== "string") return NextResponse.json({ error: "Bad request" }, { status: 400 });
      update = { draft_reply: body.draft.slice(0, 4000) };
      break;
    case "followup_none":
    case "followup_answered": {
      if (lead.status !== "posted") return NextResponse.json({ error: "This post is not marked as posted." }, { status: 400 });
      if (!manager && lead.handled_by !== me) {
        return NextResponse.json({ error: "Only the person who posted this can check it." }, { status: 403 });
      }
      update = {
        followup_at: now,
        followup_count: (lead.followup_count ?? 0) + 1,
        followup_answered: (lead.followup_answered ?? 0) + (body.action === "followup_answered" ? 1 : 0),
      };
      break;
    }
    case "assign": {
      if (!manager) return NextResponse.json({ error: "Only managers can assign posts." }, { status: 403 });
      const target = body.assignTo ?? null;
      if (target !== null && !/^[0-9a-f-]{36}$/i.test(target)) {
        return NextResponse.json({ error: "Bad request" }, { status: 400 });
      }
      update = { assigned_to: target };
      break;
    }
    default:
      return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  if (Object.keys(update).length > 0) {
    // Only apply if nobody else took or changed the post since we read it (F35).
    let query = supabase.from("radar_leads").update(update).eq("id", body.id).eq("status", lead.status);
    query = lead.assigned_to ? query.eq("assigned_to", lead.assigned_to) : query.is("assigned_to", null);
    const { data: changed, error } = await query.select("id");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!changed || changed.length === 0) {
      return NextResponse.json({ error: "Someone else just changed this post. Reload the page." }, { status: 409 });
    }
  }
  return NextResponse.json({ ok: true });
}
