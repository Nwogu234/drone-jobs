import { NextResponse } from "next/server";
import { can, requireAdmin } from "@/lib/admin-auth";
import { checkDomain, normaliseDomain, suggestedStatus } from "@/lib/domain-health";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function back(request: Request, query = "", anchor = "") {
  return NextResponse.redirect(new URL(`/admin/domains${query}${anchor}`, request.url), 303);
}

function text(form: FormData, key: string, max = 300): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Sending domains: add, check, confirm a listing, retire. */
export async function POST(request: Request) {
  const session = await requireAdmin("domains");
  if (!session) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  if (!form) return back(request, "?error=form");
  const action = text(form, "action");
  const supabase = getServiceClient();
  const who = session.name;

  if (action === "add") {
    if (!can(session, "manageDomains")) return back(request, "?error=role");
    const domain = normaliseDomain(text(form, "domain", 253));
    if (!domain) return back(request, "?error=domain");
    const { error } = await supabase.from("sending_domains").insert({
      domain,
      provider: text(form, "provider", 60) || "IONOS",
      mailboxes: text(form, "mailboxes", 1000),
    });
    if (error) return back(request, error.code === "23505" ? "?error=exists" : "?error=save");
    return back(request, "?done=added");
  }

  const id = text(form, "id", 64);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return back(request, "?error=form");
  const { data: row } = await supabase.from("sending_domains").select("*").eq("id", id).maybeSingle();
  if (!row) return back(request, "?error=missing");
  const anchor = `#domain-${id}`;

  switch (action) {
    case "check": {
      const check = await checkDomain(row.domain as string);
      const update: Record<string, unknown> = { last_check: check, last_checked_at: check.checkedAt };
      if (row.status === "active" || row.status === "watch") update.status = suggestedStatus(check);
      // Only move status if it has not changed since we read it (a retired domain stays retired).
      const { error } = await supabase.from("sending_domains").update(update).eq("id", id).eq("status", row.status);
      if (error) return back(request, "?error=save", anchor);
      return back(request, "?done=checked", anchor);
    }
    case "confirm_listed": {
      const evidence = text(form, "evidence", 500);
      if (!evidence) return back(request, "?error=evidence", anchor);
      if (row.status === "retired") return back(request, "?error=form", anchor);
      const { error } = await supabase
        .from("sending_domains")
        .update({ status: "listed", listed_evidence: evidence, handled_by: who })
        .eq("id", id)
        .neq("status", "retired");
      if (error) return back(request, "?error=save", anchor);
      return back(request, "?done=listed", anchor);
    }
    case "clear": {
      // Un-blacklisting a listed domain puts it back into sending, so only managers may do it.
      // Workers may still clear a domain that was only on watch.
      if (row.status === "listed" && !can(session, "manageDomains")) return back(request, "?error=role", anchor);
      if (row.status === "retired") return back(request, "?error=form", anchor);
      const { error } = await supabase
        .from("sending_domains")
        .update({ status: "active", listed_evidence: null, handled_by: who })
        .eq("id", id)
        .neq("status", "retired");
      if (error) return back(request, "?error=save", anchor);
      return back(request, "?done=cleared", anchor);
    }
    case "retire": {
      if (row.status !== "listed") return back(request, "?error=not-listed", anchor);
      const paused = form.get("paused_in_instantly") === "on";
      const cancelled = form.get("cancelled_at_provider") === "on";
      const reason = text(form, "retire_reason", 500);
      if (!paused || !cancelled || !reason) return back(request, "?error=retire-steps", anchor);
      const { error } = await supabase
        .from("sending_domains")
        .update({
          status: "retired",
          paused_in_instantly: true,
          cancelled_at_provider: true,
          retire_reason: reason,
          retired_at: new Date().toISOString(),
          handled_by: who,
        })
        .eq("id", id)
        .eq("status", "listed");
      if (error) return back(request, "?error=save", anchor);
      return back(request, "?done=retired", anchor);
    }
    case "delete": {
      if (!can(session, "manageDomains")) return back(request, "?error=role", anchor);
      await supabase.from("sending_domains").delete().eq("id", id);
      return back(request, "?done=deleted");
    }
    default:
      return back(request, "?error=form");
  }
}
