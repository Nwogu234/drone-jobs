import { NextResponse } from "next/server";
import { isDispatchAdmin } from "@/lib/admin-auth";
import { advanceRadar } from "@/lib/backlink-radar";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STATUSES = new Set(["new", "doing", "done", "skipped"]);

function back(request: Request, params: Record<string, string>) {
  const url = new URL("/admin/backlinks", request.url);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return NextResponse.redirect(url, 303);
}

/** Admin actions for /admin/backlinks: run, check progress, set status, add a country. */
export async function POST(request: Request) {
  if (!(await isDispatchAdmin())) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const op = String(form?.get("op") ?? "");
  const supabase = getServiceClient();
  const keep: Record<string, string> = {};
  const country = String(form?.get("filter_country") ?? "");
  if (country) keep.country = country;

  try {
    if (op === "run" || op === "check") {
      const only = String(form?.get("country") ?? "").toLowerCase();
      const report = await advanceRadar(supabase, {
        force: op === "run",
        onlyCountry: op === "run" && only ? only : undefined,
        waitSecs: 25,
      });
      return back(request, { ...keep, step: report.step, added: String(report.added ?? "") });
    }

    if (op === "status") {
      const id = String(form?.get("id") ?? "");
      const status = String(form?.get("status") ?? "");
      if (!STATUSES.has(status)) return back(request, { ...keep, error: "Unknown status" });
      const { error } = await supabase
        .from("backlink_prospects")
        .update({ status, done_at: status === "done" ? new Date().toISOString() : null })
        .eq("id", id);
      if (error) throw new Error(error.message);
      return back(request, keep);
    }

    if (op === "add_country") {
      const code = String(form?.get("code") ?? "").trim().toLowerCase();
      const name = String(form?.get("name") ?? "").trim();
      const queries = String(form?.get("queries") ?? "")
        .split(/\n|,/)
        .map((q) => q.trim())
        .filter(Boolean)
        .slice(0, 3);
      if (!/^[a-z]{2}$/.test(code) || !name || queries.length === 0) {
        return back(request, { error: "Give a two-letter country code, a name and at least one search." });
      }
      const { error } = await supabase
        .from("backlink_countries")
        .upsert({ code, name, queries, enabled: true }, { onConflict: "code" });
      if (error) throw new Error(error.message);
      return back(request, { added_country: code });
    }

    return back(request, { error: "Unknown action" });
  } catch (error) {
    return back(request, { ...keep, error: error instanceof Error ? error.message.slice(0, 200) : "Failed" });
  }
}
