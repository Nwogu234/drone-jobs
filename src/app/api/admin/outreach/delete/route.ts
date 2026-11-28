import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import type { Prospect } from "@/lib/outreach";
import { deleteProspect } from "@/lib/outreach-db";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin "Delete": for removal requests that arrive by reply or phone. */
export async function POST(request: Request) {
  if (!isAdminAuthenticated()) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  const supabase = getServiceClient();
  const { data } = await supabase.from("prospects").select("*").eq("id", id).maybeSingle();
  if (data) await deleteProspect(supabase, data as Prospect).catch((e) => console.error("[outreach] delete", e));
  return NextResponse.redirect(new URL("/admin/outreach?deleted=1", request.url), 303);
}
