import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { DISPUTE_RULES, EVIDENCE_BUCKET, EVIDENCE_MIME_TYPES } from "@/config/disputes";
import { canAnswer, canSubmit, caseForToken, fileLimit } from "@/lib/disputes";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";
import { cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

function extensionFor(mime: string, name: string): string {
  const fromName = name.match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase();
  if (fromName) return fromName;
  return mime.split("/")[1]?.replace("quicktime", "mov") ?? "bin";
}

/**
 * Hands the browser a one-time link to upload one evidence file straight to
 * private storage (large videos never pass through the website's server).
 */
export async function POST(request: Request, { params }: { params: { token: string } }) {
  if (!rateLimit(`dispute-upload:${clientIp(request)}`, 60, 60 * 60 * 1000)) return fail("Too many uploads. Try again later.", 429);
  const ctx = await caseForToken(params.token).catch(() => null);
  if (!ctx) return fail("This link is not valid.", 404);
  const { bundle, party } = ctx;
  const answering = canAnswer(bundle, party);
  if (!canSubmit(bundle.dispute, party) && !answering) return fail("Evidence can no longer be added to this case.", 409);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const fileName = cleanString(body?.file_name, 160) || "evidence";
  const mimeType = cleanString(body?.mime_type, 80).toLowerCase();
  const size = Number(body?.size);
  if (!(EVIDENCE_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return fail("Upload photos (JPG, PNG, WEBP, HEIC), videos (MP4, MOV, WEBM) or PDFs.");
  }
  if (!Number.isFinite(size) || size <= 0) return fail("That file is empty.");
  if (size > DISPUTE_RULES.maxFileBytes) return fail("Each file can be up to 50 MB. Trim long videos to the part that matters.");
  const own = bundle.evidence.filter((e) => e.party === party);
  const limit = fileLimit(bundle.dispute);
  if (own.length >= limit) {
    return fail(answering ? `You can add up to ${DISPUTE_RULES.maxFilesPerRound} more files with your answers.` : `You can add up to ${limit} files.`);
  }

  const supabase = getServiceClient();
  const path = `${bundle.dispute.id}/${party}/${randomUUID()}.${extensionFor(mimeType, fileName)}`;
  const { data: signed, error: signError } = await supabase.storage.from(EVIDENCE_BUCKET).createSignedUploadUrl(path);
  if (signError || !signed) {
    console.error("[disputes/upload] sign failed", signError);
    return fail("Uploads are not available right now. Please try again shortly.", 503);
  }
  const { data: row, error } = await supabase
    .from("dispute_evidence")
    .insert({
      dispute_id: bundle.dispute.id,
      party,
      storage_path: path,
      file_name: fileName,
      mime_type: mimeType,
      size_bytes: size,
      ...(answering ? { round: bundle.dispute.info_round } : {}),
    })
    .select("id")
    .single();
  if (error || !row) return fail("Could not save the file details.", 500);
  return NextResponse.json({ ok: true, id: row.id, path, uploadToken: signed.token });
}

/** Removes a file this side added but has not sent yet. */
export async function DELETE(request: Request, { params }: { params: { token: string } }) {
  const ctx = await caseForToken(params.token).catch(() => null);
  if (!ctx) return fail("This link is not valid.", 404);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const file = ctx.bundle.evidence.find((e) => e.id === body?.id && e.party === ctx.party && !e.submitted);
  if (!file || (!canSubmit(ctx.bundle.dispute, ctx.party) && !canAnswer(ctx.bundle, ctx.party))) return fail("That file cannot be removed.", 409);
  const supabase = getServiceClient();
  await supabase.storage.from(EVIDENCE_BUCKET).remove([file.storage_path]);
  await supabase.from("dispute_evidence").delete().eq("id", file.id);
  return NextResponse.json({ ok: true });
}
