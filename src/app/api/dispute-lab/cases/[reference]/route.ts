import { createHash, randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";
import { cleanMultiline, cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VOTER_COOKIE = "dl_voter";

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Anonymous votes and opinions on a published case. They never change the outcome. */
export async function POST(request: Request, { params }: { params: { reference: string } }) {
  const ip = clientIp(request);
  if (!rateLimit(`dispute-vote:${ip}`, 30, 60 * 60 * 1000)) return fail("Too many votes. Try again later.", 429);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || cleanString(body.website, 100)) return NextResponse.json({ ok: true });

  const supabase = getServiceClient();
  const { data: dispute } = await supabase
    .from("disputes")
    .select("id")
    .eq("reference", cleanString(params.reference, 20).toUpperCase())
    .not("published_at", "is", null)
    .maybeSingle();
  if (!dispute) return fail("Case not found.", 404);

  let voterId = cookies().get(VOTER_COOKIE)?.value;
  const isNew = !voterId || !/^[A-Za-z0-9_-]{16,64}$/.test(voterId);
  if (isNew) voterId = randomBytes(18).toString("base64url");
  const voterHash = createHash("sha256").update(`dispute-lab-voter:${voterId}`).digest("hex");

  if (body.kind === "vote") {
    if (typeof body.fair !== "boolean") return fail("Choose fair or unfair.");
    await supabase
      .from("dispute_votes")
      .upsert({ dispute_id: dispute.id, voter_hash: voterHash, fair: body.fair }, { onConflict: "dispute_id,voter_hash" });
  } else if (body.kind === "opinion") {
    if (!rateLimit(`dispute-opinion:${ip}`, 5, 60 * 60 * 1000)) return fail("You have shared a lot of opinions. Try again later.", 429);
    const text = cleanMultiline(body.body, 600);
    if (text.length < 3) return fail("Write a few words.");
    const { error } = await supabase.from("dispute_opinions").insert({ dispute_id: dispute.id, voter_hash: voterHash, body: text });
    if (error) return fail("Could not save your opinion.", 500);
  } else {
    return fail("Unknown request.");
  }

  const response = NextResponse.json({ ok: true });
  if (isNew) {
    response.cookies.set(VOTER_COOKIE, voterId as string, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 365,
      path: "/",
    });
  }
  return response;
}
