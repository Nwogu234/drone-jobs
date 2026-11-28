import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { rescueJob } from "@/lib/job-rescue";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * "Find pilots for this job". A team member presses it after checking the
 * job is real, which is the verification step before anyone is emailed.
 */
export async function POST(request: Request) {
  if (!(await requireAdmin("dispatch"))) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const briefId = String(form?.get("brief") ?? "");
  if (!UUID.test(briefId)) return NextResponse.redirect(new URL("/admin", request.url), 303);

  const params = new URLSearchParams();
  try {
    const report = await rescueJob(getServiceClient(), briefId);
    params.set("result", `${report.found}:${report.sent}:${report.waiting}`);
    if (report.notes.length) params.set("notes", report.notes.slice(0, 5).join(" | "));
  } catch (error) {
    params.set("error", error instanceof Error ? error.message : "Search failed.");
  }
  return NextResponse.redirect(new URL(`/admin/rescue/${briefId}?${params}`, request.url), 303);
}
