import { NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { isDispatchAdmin } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Hide a portfolio item from the public (unsuitable, not the pilot's work, shows
 * someone's face or number plate), show it again, or delete it with its files.
 */
export async function POST(request: Request) {
  const back = (msg: string) => NextResponse.redirect(new URL(`/admin/portfolio?done=${msg}`, request.url), 303);
  if (!(await isDispatchAdmin())) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  const action = String(form?.get("action") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return back("error");
  const supabase = getServiceClient();
  if (action === "delete") {
    const { data } = await supabase.from("pilot_media").select("url, thumb_url").eq("id", id).maybeSingle();
    const { error } = await supabase.from("pilot_media").delete().eq("id", id);
    if (error) return back("error");
    if (data) await del([data.url, data.thumb_url]).catch((e) => console.error("[admin portfolio] delete files", e));
    return back("deleted");
  }
  const hide = action === "hide";
  if (!hide && action !== "show") return back("error");
  const { error } = await supabase
    .from("pilot_media")
    .update({ hidden_at: hide ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return back("error");
  return back(hide ? "hidden" : "shown");
}
