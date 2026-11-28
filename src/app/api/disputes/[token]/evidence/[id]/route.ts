import { NextResponse } from "next/server";
import { canSeeEvidence, caseForToken, evidenceLink } from "@/lib/disputes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Opens one evidence file for a side of the case, through a link that works for 10 minutes. */
export async function GET(_request: Request, { params }: { params: { token: string; id: string } }) {
  const ctx = await caseForToken(params.token).catch(() => null);
  const file = ctx?.bundle.evidence.find((e) => e.id === params.id);
  if (!ctx || !file || !canSeeEvidence(ctx.bundle.dispute, ctx.party, file)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const url = await evidenceLink(file.storage_path);
  if (!url) return new NextResponse("File not available", { status: 404 });
  return NextResponse.redirect(url, 302);
}
