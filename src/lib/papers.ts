import type { SupabaseClient } from "@supabase/supabase-js";
import { PAPERS_BUCKET, type PaperLabels, type PapersDraft } from "@/config/papers";
import { getPublicClient } from "@/lib/supabase";

/** The private row: only the server, the pilot and the admin team see it. */
export interface PilotPapersRow {
  pilot_id: string;
  updated_at: string;
  certificate_number: string | null;
  certificate_holder: string | null;
  insurer: string | null;
  insurance_expires_on: string | null;
  proof_path: string | null;
  proof_name: string | null;
  proof_added_at: string | null;
  share_proof: boolean;
}

/** A pilot's row, null when they added nothing, undefined when the table is not set up yet. */
export async function loadPapers(supabase: SupabaseClient, pilotId: string): Promise<PilotPapersRow | null | undefined> {
  const { data, error } = await supabase.from("pilot_papers").select("*").eq("pilot_id", pilotId).maybeSingle();
  if (error) {
    console.error("[papers] could not load", error.message);
    return undefined;
  }
  return data as PilotPapersRow | null;
}

export function papersDraft(row: PilotPapersRow | null | undefined): PapersDraft {
  return {
    certificateNumber: row?.certificate_number ?? "",
    certificateHolder: row?.certificate_holder ?? "",
    insurer: row?.insurer ?? "",
    insuranceExpiresOn: row?.insurance_expires_on ?? "",
    proofName: row?.proof_path ? (row.proof_name ?? "Proof of insurance") : null,
    shareProof: Boolean(row?.share_proof),
  };
}

export function isExpired(date: string | null | undefined): boolean {
  return Boolean(date) && (date as string) < new Date().toISOString().slice(0, 10);
}

/** What a client sees about a pilot who quoted them. */
export interface ClientPapers {
  certificateNumber: string | null;
  certificateHolder: string | null;
  insurer: string | null;
  insuranceExpiresOn: string | null;
  proof: "open" | "added" | "none";
}

export async function loadClientPapers(supabase: SupabaseClient, pilotIds: string[]): Promise<Map<string, ClientPapers>> {
  const result = new Map<string, ClientPapers>();
  if (pilotIds.length === 0) return result;
  const { data, error } = await supabase.from("pilot_papers").select("*").in("pilot_id", pilotIds);
  if (error) {
    console.error("[papers] could not load for client", error.message);
    return result;
  }
  for (const row of (data ?? []) as PilotPapersRow[]) {
    // Out-of-date cover is left out rather than shown as if it still counted.
    const current = !isExpired(row.insurance_expires_on);
    const papers: ClientPapers = {
      certificateNumber: row.certificate_number,
      certificateHolder: row.certificate_number ? row.certificate_holder : null,
      insurer: current ? row.insurer : null,
      insuranceExpiresOn: current ? row.insurance_expires_on : null,
      proof: !current || !row.proof_path ? "none" : row.share_proof ? "open" : "added",
    };
    if (papers.certificateNumber || papers.insurer || papers.insuranceExpiresOn || papers.proof !== "none") {
      result.set(row.pilot_id, papers);
    }
  }
  return result;
}

/** Public labels for one listed pilot. */
export async function loadPaperLabels(pilotId: string): Promise<PaperLabels> {
  const { data } = (await getPublicClient()
    ?.from("pilot_paper_labels")
    .select("has_certificate, has_insurance_proof")
    .eq("pilot_id", pilotId)
    .maybeSingle()) ?? { data: null };
  return { hasCertificate: Boolean(data?.has_certificate), hasInsuranceProof: Boolean(data?.has_insurance_proof) };
}

/** A link to the private file that works for 10 minutes. */
export async function proofLink(supabase: SupabaseClient, path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(PAPERS_BUCKET).createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}
