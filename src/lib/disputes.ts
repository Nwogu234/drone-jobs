import { createHash, randomBytes } from "crypto";
import { DISPUTE_RULES, EVIDENCE_BUCKET, OUTCOME_LABELS, categoryLabel } from "@/config/disputes";
import { absoluteUrl } from "@/config/site";
import { briefReference, serviceName } from "@/lib/brief-text";
import {
  draftVerdict,
  hasDisputeAi,
  writeRundown,
  type AiDraft,
  type CaseForAi,
  type EvidenceForAi,
  type Rundown,
} from "@/lib/dispute-ai";
import { adminNotificationEmail, disputeEmail, sendEmails, type EmailMessage } from "@/lib/email";
import { getServiceClient } from "@/lib/supabase";
import type { JobBrief, Pilot } from "@/lib/types";

export type Party = "claimant" | "respondent";
export type DisputeStatus =
  | "draft"
  | "awaiting_response"
  | "awaiting_review"
  | "decided"
  | "appealed"
  | "withdrawn";

export interface Dispute {
  id: string;
  created_at: string;
  updated_at: string;
  reference: string;
  brief_id: string;
  pilot_id: string;
  client_email: string;
  claimant_role: "client" | "pilot";
  pilot_not_matched: boolean;
  category: string;
  amount: number | null;
  currency: string | null;
  status: DisputeStatus;
  claimant_statement: string | null;
  respondent_statement: string | null;
  claimant_rundown: Rundown | null;
  respondent_rundown: Rundown | null;
  submitted_at: string | null;
  response_due_at: string | null;
  responded_at: string | null;
  decided_without_reply: boolean;
  ai_draft: AiDraft | null;
  ai_error: string | null;
  verdict_outcome: AiDraft["outcome"] | null;
  verdict_summary: string | null;
  verdict_remedy: string | null;
  strike_party: "pilot" | "client" | null;
  decided_at: string | null;
  decided_by: string | null;
  appeal_party: Party | null;
  appeal_text: string | null;
  appealed_at: string | null;
  appeal_result: string | null;
  appeal_decided_at: string | null;
  /** True while this side has asked for the case to be taken out of the gallery. The company decides. */
  claimant_opt_out: boolean;
  respondent_opt_out: boolean;
  gallery_request_note: string | null;
  gallery_request_at: string | null;
  public_summary: string | null;
  published_at: string | null;
}

export interface Evidence {
  id: string;
  created_at: string;
  dispute_id: string;
  party: Party;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  submitted: boolean;
}

export interface CaseBundle {
  dispute: Dispute;
  brief: JobBrief;
  pilot: Pilot;
  evidence: Evidence[];
}

// ---------------------------------------------------------------------------
// Private links
// ---------------------------------------------------------------------------

export function newToken(): string {
  return randomBytes(24).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function caseUrl(token: string): string {
  return absoluteUrl(`/dispute-lab/case/${token}`);
}

export function newReference(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(6);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return `DL-${out}`;
}

/** Turns a job reference like "DJ-1A2B3C4D" (or the full id) into the id prefix to search for. */
export function referencePrefix(input: string): string | null {
  const clean = input.trim().toLowerCase().replace(/^dj-?/, "").replace(/[^0-9a-f]/g, "");
  return clean.length >= 8 ? clean.slice(0, 8) : null;
}

export async function grantAccess(disputeId: string, party: Party, email: string): Promise<string> {
  const token = newToken();
  const { error } = await getServiceClient()
    .from("dispute_access")
    .insert({ token_hash: hashToken(token), dispute_id: disputeId, party, email });
  if (error) throw new Error(error.message);
  return token;
}

export async function resolveAccess(token: string): Promise<{ party: Party; email: string; disputeId: string } | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const { data } = await getServiceClient()
    .from("dispute_access")
    .select("dispute_id, party, email")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (!data) return null;
  return { party: data.party as Party, email: data.email as string, disputeId: data.dispute_id as string };
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

export async function loadCase(disputeId: string): Promise<CaseBundle | null> {
  const supabase = getServiceClient();
  const { data: dispute, error } = await supabase.from("disputes").select("*").eq("id", disputeId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!dispute) return null;
  const [briefRes, pilotRes, evidenceRes] = await Promise.all([
    supabase.from("job_briefs").select("*").eq("id", dispute.brief_id).maybeSingle(),
    supabase.from("pilots").select("*").eq("id", dispute.pilot_id).maybeSingle(),
    supabase.from("dispute_evidence").select("*").eq("dispute_id", disputeId).order("created_at"),
  ]);
  if (!briefRes.data || !pilotRes.data) return null;
  return {
    dispute: dispute as Dispute,
    brief: briefRes.data as JobBrief,
    pilot: pilotRes.data as Pilot,
    evidence: ((evidenceRes.data ?? []) as Evidence[]),
  };
}

export async function updateDispute(id: string, patch: Partial<Dispute>): Promise<void> {
  const { error } = await getServiceClient()
    .from("disputes")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** A link to one evidence file that works for 10 minutes. */
export async function evidenceLink(path: string): Promise<string | null> {
  const { data } = await getServiceClient().storage.from(EVIDENCE_BUCKET).createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}

export function formatAmount(d: Pick<Dispute, "amount" | "currency">): string | null {
  if (d.amount == null) return null;
  const currency = (d.currency || "GBP").toUpperCase();
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(Number(d.amount));
  } catch {
    return `${currency} ${Number(d.amount).toFixed(2)}`;
  }
}

export function partyRole(d: Pick<Dispute, "claimant_role">, party: Party): "client" | "pilot" {
  if (party === "claimant") return d.claimant_role;
  return d.claimant_role === "client" ? "pilot" : "client";
}

export function partyEmail(bundle: CaseBundle, party: Party): string {
  return partyRole(bundle.dispute, party) === "client" ? bundle.brief.client_email : bundle.pilot.email;
}

export function appealOpen(d: Dispute): boolean {
  if (d.status !== "decided" || !d.decided_at || d.appeal_party) return false;
  return Date.now() < new Date(d.decided_at).getTime() + DISPUTE_RULES.appealDays * 86400000;
}

// ---------------------------------------------------------------------------
// AI
// ---------------------------------------------------------------------------

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_IMAGE_BYTES = 3_700_000;
const MAX_PDF_BYTES = 8_000_000;
const MAX_TOTAL_BYTES = 20_000_000;
const MAX_IMAGES = 16;

async function evidenceForAi(evidence: Evidence[]): Promise<EvidenceForAi[]> {
  const storage = getServiceClient().storage.from(EVIDENCE_BUCKET);
  let total = 0;
  let images = 0;
  const out: EvidenceForAi[] = [];
  for (const file of evidence.filter((e) => e.submitted)) {
    const item: EvidenceForAi = { party: file.party, fileName: file.file_name, mimeType: file.mime_type };
    const readable =
      (IMAGE_TYPES.has(file.mime_type) && file.size_bytes <= MAX_IMAGE_BYTES && images < MAX_IMAGES) ||
      (file.mime_type === "application/pdf" && file.size_bytes <= MAX_PDF_BYTES);
    if (readable && total + file.size_bytes <= MAX_TOTAL_BYTES) {
      const { data } = await storage.download(file.storage_path);
      if (data) {
        item.base64 = Buffer.from(await data.arrayBuffer()).toString("base64");
        total += file.size_bytes;
        if (IMAGE_TYPES.has(file.mime_type)) images += 1;
      }
    }
    out.push(item);
  }
  return out;
}

function caseForAi(bundle: CaseBundle): CaseForAi {
  const d = bundle.dispute;
  return {
    reference: d.reference,
    claimantRole: d.claimant_role,
    category: d.category,
    amount: formatAmount(d),
    serviceSlug: bundle.brief.service_slug,
    jobLocation: bundle.brief.job_location_query,
    jobDetails: bundle.brief.project_details,
    jobPostedAt: bundle.brief.created_at,
    pilotNotMatched: d.pilot_not_matched,
    claimantStatement: d.claimant_statement ?? "",
    respondentStatement: d.respondent_statement,
    decidedWithoutReply: d.decided_without_reply,
  };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 300) : "Unknown error";
}

/** Writes the rundown of one side. Never throws: a failure is saved for the admin. */
export async function runRundown(bundle: CaseBundle, party: Party): Promise<Rundown | null> {
  if (!hasDisputeAi()) return null;
  try {
    const files = await evidenceForAi(bundle.evidence.filter((e) => e.party === party));
    const rundown = await writeRundown(caseForAi(bundle), party, files);
    await updateDispute(bundle.dispute.id, party === "claimant" ? { claimant_rundown: rundown } : { respondent_rundown: rundown });
    return rundown;
  } catch (error) {
    console.error(`[disputes] rundown failed for ${bundle.dispute.reference}:`, error);
    await updateDispute(bundle.dispute.id, { ai_error: `Rundown: ${errorText(error)}` }).catch(() => {});
    return null;
  }
}

/** Writes the recommended decision and hands the case to an admin. Never throws. */
export async function runDeliberation(bundle: CaseBundle): Promise<void> {
  let patch: Partial<Dispute> = { status: "awaiting_review" };
  if (!hasDisputeAi()) {
    patch.ai_error = "The AI is not switched on (ANTHROPIC_API_KEY is missing). Decide this case by hand.";
  } else {
    try {
      const files = await evidenceForAi(bundle.evidence);
      const draft = await draftVerdict(caseForAi(bundle), files);
      patch = { ...patch, ai_draft: draft, ai_error: null, public_summary: draft.public_summary };
    } catch (error) {
      console.error(`[disputes] deliberation failed for ${bundle.dispute.reference}:`, error);
      patch.ai_error = `Decision: ${errorText(error)}`;
    }
  }
  await updateDispute(bundle.dispute.id, patch);
  const note = adminNotificationEmail(`Dispute ${bundle.dispute.reference} is ready for your decision`, [
    `${categoryLabel(bundle.dispute.category)}. ${serviceName(bundle.brief.service_slug)} in ${bundle.brief.job_location_query}.`,
    patch.ai_draft ? `AI recommends: ${OUTCOME_LABELS[patch.ai_draft.outcome]}.` : patch.ai_error ?? "",
    absoluteUrl(`/admin/disputes/${bundle.dispute.id}`),
  ]);
  if (note) await sendEmails([note]);
}

/**
 * Cases where the other side missed the deadline go to the AI on the evidence it has.
 * Runs when the admin page or a case page opens, and from /api/cron/disputes.
 */
export async function sweepOverdue(limit = 2): Promise<number> {
  const supabase = getServiceClient();
  const { data } = await supabase
    .from("disputes")
    .select("id")
    .eq("status", "awaiting_response")
    .lt("response_due_at", new Date().toISOString())
    .limit(limit);
  let done = 0;
  for (const row of data ?? []) {
    // Claim the case first so two sweeps never decide it twice.
    const { data: claimed } = await supabase
      .from("disputes")
      .update({ status: "awaiting_review", decided_without_reply: true, updated_at: new Date().toISOString() })
      .eq("id", row.id)
      .eq("status", "awaiting_response")
      .select("id");
    if (!claimed?.length) continue;
    const bundle = await loadCase(row.id);
    if (bundle) {
      await runDeliberation(bundle);
      done += 1;
    }
  }
  return done;
}

// ---------------------------------------------------------------------------
// Strikes
// ---------------------------------------------------------------------------

export interface Strike {
  id: string;
  created_at: string;
  dispute_id: string | null;
  party_type: "pilot" | "client";
  pilot_id: string | null;
  client_email: string | null;
  reason: string;
  expires_at: string;
  revoked_at: string | null;
  revoked_reason: string | null;
}

export async function activeStrikeCount(target: { pilotId?: string; clientEmail?: string }): Promise<number> {
  let query = getServiceClient()
    .from("strikes")
    .select("id", { count: "exact", head: true })
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString());
  query = target.pilotId ? query.eq("pilot_id", target.pilotId) : query.eq("client_email", (target.clientEmail ?? "").toLowerCase());
  const { count } = await query;
  return count ?? 0;
}

/** True when a client email has reached the strike limit and may not post jobs. */
export async function isClientSuspended(email: string): Promise<boolean> {
  try {
    return (await activeStrikeCount({ clientEmail: email })) >= DISPUTE_RULES.strikesToSuspend;
  } catch {
    // The Dispute Lab tables may not exist yet. Never block the quote form for that.
    return false;
  }
}

async function syncPilotSuspension(pilotId: string): Promise<boolean> {
  const count = await activeStrikeCount({ pilotId });
  const suspended = count >= DISPUTE_RULES.strikesToSuspend;
  const supabase = getServiceClient();
  const { data: pilot } = await supabase.from("pilots").select("suspended_at").eq("id", pilotId).maybeSingle();
  if (suspended && !pilot?.suspended_at) {
    await supabase.from("pilots").update({ is_verified: false, suspended_at: new Date().toISOString() }).eq("id", pilotId);
  } else if (!suspended && pilot?.suspended_at) {
    await supabase.from("pilots").update({ is_verified: true, suspended_at: null }).eq("id", pilotId);
  }
  return suspended;
}

export async function applyStrike(bundle: CaseBundle, party: "pilot" | "client", reason: string): Promise<number> {
  const expires = new Date();
  expires.setMonth(expires.getMonth() + DISPUTE_RULES.strikeMonths);
  const { error } = await getServiceClient()
    .from("strikes")
    .insert({
      dispute_id: bundle.dispute.id,
      party_type: party,
      pilot_id: party === "pilot" ? bundle.pilot.id : null,
      client_email: party === "client" ? bundle.brief.client_email.toLowerCase() : null,
      reason,
      expires_at: expires.toISOString(),
    });
  if (error) throw new Error(error.message);
  if (party === "pilot") await syncPilotSuspension(bundle.pilot.id);
  return party === "pilot"
    ? activeStrikeCount({ pilotId: bundle.pilot.id })
    : activeStrikeCount({ clientEmail: bundle.brief.client_email });
}

export async function revokeStrikesFor(disputeId: string, reason: string): Promise<void> {
  const supabase = getServiceClient();
  const { data } = await supabase
    .from("strikes")
    .update({ revoked_at: new Date().toISOString(), revoked_reason: reason })
    .eq("dispute_id", disputeId)
    .is("revoked_at", null)
    .select("pilot_id");
  for (const row of data ?? []) {
    if (row.pilot_id) await syncPilotSuspension(row.pilot_id as string);
  }
}

export async function revokeStrike(strikeId: string, reason: string): Promise<void> {
  const { data } = await getServiceClient()
    .from("strikes")
    .update({ revoked_at: new Date().toISOString(), revoked_reason: reason })
    .eq("id", strikeId)
    .select("pilot_id");
  const pilotId = data?.[0]?.pilot_id as string | null | undefined;
  if (pilotId) await syncPilotSuspension(pilotId);
}

// ---------------------------------------------------------------------------
// Emails to the two sides
// ---------------------------------------------------------------------------

export function disputeTitle(bundle: CaseBundle): string {
  return `${bundle.dispute.reference} · ${serviceName(bundle.brief.service_slug)} job ${briefReference(bundle.brief.id)}`;
}

export async function notifyParty(
  bundle: CaseBundle,
  party: Party,
  subject: string,
  paragraphs: string[],
  button: { label: string; token: string },
): Promise<void> {
  const message: EmailMessage = disputeEmail(partyEmail(bundle, party), subject, disputeTitle(bundle), paragraphs, {
    label: button.label,
    url: caseUrl(button.token),
  });
  await sendEmails([message]);
}

/** A fresh link for a side, used when the server needs to email them. */
export async function linkFor(disputeId: string, party: Party, email: string): Promise<string> {
  return grantAccess(disputeId, party, email);
}

/** The case and side behind a private link, or null. */
export async function caseForToken(token: string): Promise<{ party: Party; email: string; bundle: CaseBundle } | null> {
  const access = await resolveAccess(token);
  if (!access) return null;
  const bundle = await loadCase(access.disputeId);
  if (!bundle) return null;
  return { party: access.party, email: access.email, bundle };
}

/** Whether this side may add evidence and send their statement right now. */
export function canSubmit(d: Dispute, party: Party): boolean {
  return (party === "claimant" && d.status === "draft") || (party === "respondent" && d.status === "awaiting_response");
}

/** Whether this side may open a file. Each side sees its own files; the other side's once it is their turn or the case is decided. */
export function canSeeEvidence(d: Dispute, viewer: Party, file: Pick<Evidence, "party" | "submitted">): boolean {
  if (file.party === viewer) return true;
  if (!file.submitted) return false;
  if (viewer === "respondent") return d.status !== "draft";
  return d.status === "decided" || d.status === "appealed";
}
