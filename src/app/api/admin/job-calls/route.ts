import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { switchJobCalls } from "@/lib/job-calls";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Owner only: switches the emails about found jobs on or off. The next run sends them. */
export async function POST(request: Request) {
  if (!(await requireAdmin("settings"))) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const mode = form?.get("mode");
  const back = (result: string) => NextResponse.redirect(new URL(`/admin/found-jobs?${result}#job-emails`, request.url), 303);
  if (mode !== "on" && mode !== "off") return back("error=calls");
  try {
    await switchJobCalls(getServiceClient(), mode, form?.get("detail") === "job" ? "job" : "area");
    return back(`done=calls-${mode}`);
  } catch (error) {
    console.error("[job-calls] could not switch", error);
    return back("error=calls");
  }
}
