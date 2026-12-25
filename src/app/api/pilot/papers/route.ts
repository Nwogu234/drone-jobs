import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { MAX_PROOF_BYTES, PAPERS_BUCKET, PROOF_TYPES } from "@/config/papers";
import { pilotFromToken } from "@/lib/bids";
import { adminNotificationEmail, sendEmail } from "@/lib/email";
import { loadPapers, papersDraft, proofLink } from "@/lib/papers";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceClient } from "@/lib/supabase";
import { cleanString } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

/** A real calendar date as YYYY-MM-DD, or null. */
function cleanDate(value: string): string | null {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

/**
 * The pilot desk's certificate and insurance section, authorised by the
 * pilot's private desk link. Every field is optional and can be cleared.
 *   save    the typed details
 *   share   let clients they quoted open the file, or stop
 *   upload  a one-time link to send the insurance file straight to private storage
 *   attach  record the file once it has arrived, replacing any earlier one
 *   view    a 10-minute link to the pilot's own file
 *   remove  delete the file
 */
export async function POST(request: Request) {
  if (!rateLimit(`papers:${clientIp(request)}`, 40, 10 * 60 * 1000)) {
    return fail("Too many requests. Wait a few minutes and try again.", 429);
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const supabase = getServiceClient();
  const pilot = typeof body?.token === "string" ? await pilotFromToken(supabase, body.token).catch(() => null) : null;
  if (!body || !pilot) return fail("This link has expired. Ask for a new pilot desk link.", 401);
  const current = await loadPapers(supabase, pilot.id);
  if (current === undefined) return fail("This section switches on shortly. Nothing was saved.", 503);

  const save = async (fields: Record<string, unknown>) => {
    const { error } = await supabase
      .from("pilot_papers")
      .upsert({ pilot_id: pilot.id, ...fields, updated_at: new Date().toISOString() }, { onConflict: "pilot_id" });
    if (error) console.error("[papers] could not save", error.message);
    return !error;
  };
  const deleteFile = async (path: string) => {
    const { error } = await supabase.storage.from(PAPERS_BUCKET).remove([path]);
    if (error) console.error("[papers] could not delete file", error.message);
  };
  const tellOwner = async (what: string) => {
    const message = adminNotificationEmail(`${what}: ${pilot.business_name}`, [
      `${pilot.business_name} (${pilot.city}) added this to their profile: ${what.toLowerCase()}.`,
      "Clients see it as added by the pilot, not as checked by us. You can read it on the Portfolios page in the admin.",
    ]);
    if (message) await sendEmail(message).catch(() => undefined);
  };

  switch (body.action) {
    case "save": {
      const rawDate = cleanString(body.insuranceExpiresOn, 10);
      const expires = cleanDate(rawDate);
      if (rawDate && !expires) return fail("Check the insurance end date, or leave it blank.");
      const number = cleanString(body.certificateNumber, 80) || null;
      const ok = await save({
        certificate_number: number,
        certificate_holder: cleanString(body.certificateHolder, 120) || null,
        insurer: cleanString(body.insurer, 120) || null,
        insurance_expires_on: expires,
      });
      if (!ok) return fail("Not saved. Try again.", 500);
      if (number && !current?.certificate_number) await tellOwner("Operator certificate");
      return NextResponse.json({ ok: true, papers: papersDraft(await loadPapers(supabase, pilot.id)) });
    }
    case "share": {
      return (await save({ share_proof: body.on === true })) ? NextResponse.json({ ok: true }) : fail("Not saved. Try again.", 500);
    }
    case "upload": {
      const extension = PROOF_TYPES[cleanString(body.mimeType, 80).toLowerCase()];
      const size = Number(body.size);
      if (!extension) return fail("Choose a PDF or a photo (JPG, PNG, WEBP or HEIC).");
      if (!Number.isFinite(size) || size <= 0) return fail("That file is empty.");
      if (size > MAX_PROOF_BYTES) return fail("The file can be up to 10 MB.");
      const path = `${pilot.id}/${randomUUID()}.${extension}`;
      const { data, error } = await supabase.storage.from(PAPERS_BUCKET).createSignedUploadUrl(path);
      if (error || !data) {
        console.error("[papers] could not sign upload", error?.message);
        return fail("Uploads are not available right now. Try again shortly.", 503);
      }
      return NextResponse.json({ ok: true, path, uploadToken: data.token });
    }
    case "attach": {
      const path = cleanString(body.path, 200);
      // Only a file in this pilot's own folder.
      if (!path.startsWith(`${pilot.id}/`) || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z]{3,4}$/.test(path)) {
        return fail("Upload not recognised.");
      }
      const { error: missing } = await supabase.storage.from(PAPERS_BUCKET).info(path);
      if (missing) return fail("The upload did not finish. Try again.");
      const ok = await save({
        proof_path: path,
        proof_name: cleanString(body.fileName, 160) || "Proof of insurance",
        proof_added_at: new Date().toISOString(),
      });
      if (!ok) {
        await deleteFile(path);
        return fail("Not saved. Try again.", 500);
      }
      if (current?.proof_path && current.proof_path !== path) await deleteFile(current.proof_path);
      if (!current?.proof_path) await tellOwner("Proof of insurance");
      return NextResponse.json({ ok: true, papers: papersDraft(await loadPapers(supabase, pilot.id)) });
    }
    case "view": {
      const url = current?.proof_path ? await proofLink(supabase, current.proof_path) : null;
      return url ? NextResponse.json({ ok: true, url }) : fail("File not available.", 404);
    }
    case "remove": {
      if (current?.proof_path) {
        if (!(await save({ proof_path: null, proof_name: null, proof_added_at: null }))) {
          return fail("Not removed. Try again.", 500);
        }
        await deleteFile(current.proof_path);
      }
      return NextResponse.json({ ok: true, papers: papersDraft(await loadPapers(supabase, pilot.id)) });
    }
    default:
      return fail("Action not recognised.");
  }
}
