import { NextResponse } from "next/server";
import { isDispatchAdmin } from "@/lib/admin-auth";
import { loadPapers, proofLink } from "@/lib/papers";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Opens a pilot's proof of insurance for the owner or a manager. */
export async function GET(request: Request, { params }: { params: { pilotId: string } }) {
  if (!(await isDispatchAdmin())) return NextResponse.redirect(new URL("/admin", request.url), 303);
  if (!/^[0-9a-f-]{36}$/i.test(params.pilotId)) return new NextResponse("Not found", { status: 404 });
  const supabase = getServiceClient();
  const papers = await loadPapers(supabase, params.pilotId);
  const url = papers?.proof_path ? await proofLink(supabase, papers.proof_path) : null;
  return url ? NextResponse.redirect(url, 302) : new NextResponse("File not available", { status: 404 });
}
