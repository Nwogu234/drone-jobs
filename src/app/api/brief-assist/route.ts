import { NextResponse } from "next/server";
import { getOtherCountry } from "@/config/countries";
import { getMarket } from "@/config/markets";
import { draftBrief } from "@/lib/brief-assist";
import { clientIp, sharedRateLimit } from "@/lib/rate-limit";
import { cleanMultiline, cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Turns a client's own description of a job into a brief pilots can quote
 * from, with the closest listed service. Never blocks the client: if the AI
 * is unavailable their own words come back unchanged.
 */
export async function POST(request: Request) {
  if (!(await sharedRateLimit(`brief-assist:${clientIp(request)}`, 12, 10 * 60 * 1000))) {
    return NextResponse.json(
      { ok: false, error: "Too many tries. You can still send the brief in your own words." },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }

  const description = cleanMultiline(body.description, 1500);
  if (description.length < 12) {
    return NextResponse.json(
      { ok: false, error: "Tell us a little more about what you need." },
      { status: 400 },
    );
  }
  const countryCode = cleanString(body.country, 4).toLowerCase();
  const countryName = getMarket(countryCode)?.name ?? getOtherCountry(countryCode)?.name ?? "not given";

  const draft = await draftBrief(description, countryName);
  return NextResponse.json({ ok: true, ...draft });
}
