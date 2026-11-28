import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { runFinder } from "@/lib/prospect-finder";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Admin "Run finder now". */
export async function POST(request: Request) {
  if (!isAdminAuthenticated()) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const params = new URLSearchParams();
  try {
    const report = await runFinder(getServiceClient());
    params.set("found", `${report.discovered}:${report.checked}:${report.added}`);
    if (report.notes.length) params.set("problems", report.notes.slice(0, 5).join("; "));
  } catch (error) {
    params.set("error", error instanceof Error ? error.message : "Finder failed.");
  }
  return NextResponse.redirect(new URL(`/admin/outreach?${params}`, request.url), 303);
}
