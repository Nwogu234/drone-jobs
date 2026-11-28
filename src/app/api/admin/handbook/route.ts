import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KINDS = new Set(["task", "rule", "guide"]);
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

function back(request: Request, query = "", anchor = "") {
  return NextResponse.redirect(new URL(`/admin/handbook${query}${anchor}`, request.url), 303);
}

function text(form: FormData, key: string, max = 200): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Add, edit or remove handbook entries. Lord and Management admins. */
export async function POST(request: Request) {
  const session = await requireAdmin("editHandbook");
  if (!session) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  if (!form) return back(request, "?error=form");

  const action = text(form, "action");
  const id = text(form, "id", 64);
  const supabase = getServiceClient();
  const who = session.name;

  if (action === "delete") {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return back(request, "?error=form");
    const { error } = await supabase.from("handbook_entries").delete().eq("id", id);
    return back(request, error ? "?error=save" : "?done=deleted");
  }

  if (action !== "save") return back(request, "?error=form");

  const kind = text(form, "kind");
  const title = text(form, "title", 140);
  const howOften = text(form, "how_often", 140);
  const summary = text(form, "summary", 400);
  let body = text(form, "body", 20_000);
  const order = Number.parseInt(text(form, "sort_order", 6), 10);
  if (!KINDS.has(kind) || !title) return back(request, "?error=fields");

  // An optional screenshot: stored in the database and added to the end of the text.
  const file = form.get("image");
  if (file && typeof file === "object" && "arrayBuffer" in file && file.size > 0) {
    if (!IMAGE_TYPES.has(file.type)) return back(request, "?error=image-type");
    if (file.size > MAX_IMAGE_BYTES) return back(request, "?error=image-size");
    const data = Buffer.from(await file.arrayBuffer()).toString("base64");
    const { data: saved, error } = await supabase
      .from("handbook_images")
      .insert({ content_type: file.type, data_base64: data, uploaded_by: who })
      .select("id")
      .single();
    if (error || !saved) return back(request, "?error=save");
    const caption = text(form, "image_caption", 140).replace(/[[\]]/g, "") || "Screenshot";
    body = `${body}\n\n![${caption}](/api/admin/handbook/image/${saved.id})`.trim();
  }

  const row = {
    kind,
    title,
    how_often: kind === "task" ? howOften || null : null,
    summary: summary || null,
    body,
    sort_order: Number.isFinite(order) ? Math.max(0, Math.min(order, 9999)) : 100,
    updated_at: new Date().toISOString(),
    updated_by: who,
  };

  if (id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return back(request, "?error=form");
    const { error } = await supabase.from("handbook_entries").update(row).eq("id", id);
    return back(request, error ? "?error=save" : "?done=saved", error ? "" : `#entry-${id}`);
  }
  const { data: created, error } = await supabase.from("handbook_entries").insert(row).select("id").single();
  return back(request, error ? "?error=save" : "?done=added", created ? `#entry-${created.id}` : "");
}
