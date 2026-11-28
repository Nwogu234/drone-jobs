import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A screenshot added to the handbook. Signed-in admins only. */
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  if (!(await requireAdmin("radar"))) return new NextResponse("Sign in", { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return new NextResponse("Not found", { status: 404 });
  const { data } = await getServiceClient()
    .from("handbook_images")
    .select("content_type, data_base64")
    .eq("id", params.id)
    .maybeSingle();
  if (!data) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(Buffer.from(data.data_base64 as string, "base64"), {
    headers: {
      "Content-Type": data.content_type as string,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
