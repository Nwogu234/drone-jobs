import { NextResponse } from "next/server";
import { currentClient, isSameOrigin } from "@/lib/client-accounts";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import { cleanString, normalizePhone } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The client checks their name and phone number (the welcome step, or later). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  const name = cleanString(body.name, 120);
  if (name.length < 2) return NextResponse.json({ ok: false, error: "Please enter your name.", field: "name" }, { status: 400 });
  const rawPhone = cleanString(body.phone, 40);
  const phone = normalizePhone(rawPhone);
  if (rawPhone && !phone) {
    return NextResponse.json(
      { ok: false, error: "Please enter a valid phone number, or leave it blank.", field: "phone" },
      { status: 400 },
    );
  }
  try {
    const supabase = getServiceClient();
    const me = await currentClient(supabase);
    if (!me) return NextResponse.json({ ok: false, error: "Please sign in again." }, { status: 401 });
    const { error } = await supabase
      .from("client_accounts")
      .update({ name, phone: phone || null })
      .eq("id", me.id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ConfigError) return NextResponse.json({ ok: false, error: "This is not switched on yet." }, { status: 503 });
    console.error("[client-profile] failed", error);
    return NextResponse.json({ ok: false, error: "Your details were not saved. Try again." }, { status: 500 });
  }
}
