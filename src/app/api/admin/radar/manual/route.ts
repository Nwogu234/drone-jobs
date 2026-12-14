import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { sendMuseLeadsSafely } from "@/lib/radar/muse";
import { addManualLead } from "@/lib/radar/scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Someone pasted a post they found by hand. Draft a reply and put it in the queue. */
export async function POST(request: Request) {
  const session = await requireAdmin("radar");
  if (!session) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { text?: unknown; url?: unknown; where?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 6000) : "";
  const url = typeof body?.url === "string" && /^https?:\/\//.test(body.url.trim()) ? body.url.trim().slice(0, 1000) : null;
  const where = typeof body?.where === "string" ? body.where.trim().slice(0, 120) || null : null;
  if (text.length < 15) return NextResponse.json({ error: "Paste the whole post first." }, { status: 400 });
  try {
    const id = await addManualLead({ text, url, where });
    // A pasted post with a link that scores High goes to Muse too.
    if (url) await sendMuseLeadsSafely(2);
    return NextResponse.json({ id });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save" }, { status: 500 });
  }
}
