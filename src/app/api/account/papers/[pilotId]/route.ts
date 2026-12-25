import { NextResponse } from "next/server";
import { currentClient } from "@/lib/client-accounts";
import { isExpired, loadPapers, proofLink } from "@/lib/papers";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const notFound = () => new NextResponse("Not found", { status: 404 });

/**
 * Opens a pilot's proof of insurance for a signed-in client. Only when that
 * pilot has quoted this client, and has chosen to let clients open the file.
 */
export async function GET(_request: Request, { params }: { params: { pilotId: string } }) {
  if (!/^[0-9a-f-]{36}$/i.test(params.pilotId)) return notFound();
  const supabase = getServiceClient();
  const me = await currentClient(supabase).catch(() => null);
  if (!me) return notFound();
  const { data: briefs } = await supabase.from("job_briefs").select("id").eq("client_email", me.email).limit(100);
  const ids = (briefs ?? []).map((b) => b.id as string);
  if (ids.length === 0) return notFound();
  const { data: bids } = await supabase.from("bids").select("id").eq("pilot_id", params.pilotId).in("brief_id", ids).limit(1);
  if (!bids?.length) return notFound();
  const papers = await loadPapers(supabase, params.pilotId);
  if (!papers?.proof_path || !papers.share_proof || isExpired(papers.insurance_expires_on)) return notFound();
  const url = await proofLink(supabase, papers.proof_path);
  return url ? NextResponse.redirect(url, 302) : notFound();
}
