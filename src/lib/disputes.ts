import { createHash, randomBytes } from "crypto";
import { DISPUTE_RULES, EVIDENCE_BUCKET, OUTCOME_LABELS, categoryLabel } from "@/config/disputes";
import { addMonths } from "@/config/credits";
import { absoluteUrl } from "@/config/site";
import { formatBidPrice } from "@/lib/bids";
import { briefReference, serviceName } from "@/lib/brief-text";
import { canonicalEmail } from "@/lib/validation";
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
  | "awaiting_info"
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
  /** How many rounds of follow-up questions have been asked so far. */
  info_round: number;
  info_due_at: string | null;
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
  /** 0 for files sent with the statement; the question round otherwise. */
  round: number;
}

export interface Question {
  id: string;
  created_at: string;
  dispute_id: string;
  round: number;
  party: Party;
  asked_by: "ai" | "admin";
  question: string;
  answer: string | null;
  answered_at: string | null;
}

export interface CaseBundle {
  dispute: Dispute;
  brief: JobBrief;
  pilot: Pilot;
  evidence: Evidence[];
  questions: Question[];
  /** Quotes the pilot sent the client through the site on this job. */
  quotes: { price_from: number; price_to: number | null; currency: string; message: string | null; created_at: string; source: string }[];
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
  const [briefRes, pilotRes, evidenceRes, questionsRes, bidsRes] = await Promise.all([
    supabase.from("job_briefs").select("*").eq("id", dispute.brief_id).maybeSingle(),
    supabase.from("pilots").select("*").eq("id", dispute.pilot_id).maybeSingle(),
    supabase.from("dispute_evidence").select("*").eq("dispute_id", disputeId).order("created_at"),
    // Missing until the follow-up questions SQL has been run; then the case simply has none.
    supabase.from("dispute_questions").select("*").eq("dispute_id", disputeId).order("round").order("created_at"),
    supabase
      .from("bids")
      .select("price_from, price_to, currency, message, created_at, source")
      .eq("brief_id", dispute.brief_id)
      .eq("pilot_id", dispute.pilot_id),
  ]);
  if (!briefRes.data || !pilotRes.data) return null;
  return {
    dispute: { info_round: 0, info_due_at: null, ...dispute } as Dispute,
    brief: briefRes.data as JobBrief,
    pilot: pilotRes.data as Pilot,
    evidence: ((evidenceRes.data ?? []) as Evidence[]).map((e) => ({ ...e, round: e.round ?? 0 })),
    questions: questionsRes.error ? [] : ((questionsRes.data ?? []) as Question[]),
    quotes: bidsRes.error ? [] : ((bidsRes.data ?? []) as CaseBundle["quotes"]),
  };
}

export async function updateDispute(id: string, patch: Partial<Dispute>): Promise<void> {
  const { error } = await getServiceClient()
    .from("disputes")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/**
 * Moves a case on only if it is still in `from`. Returns false when another
 * admin (or a double click) already moved it, so strikes and emails are not
 * sent twice.
 */
export async function transitionDispute(id: string, from: Dispute["status"], patch: Partial<Dispute>): Promise<boolean> {
  const { data, error } = await getServiceClient()
    .from("disputes")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", from)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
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

/** Checks a file's first bytes match its declared type. */
export function looksLike(mime: string, bytes: Buffer): boolean {
  const head = bytes.subarray(0, 12);
  if (mime === "image/jpeg") return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  if (mime === "image/png") return head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mime === "image/gif") return head.subarray(0, 4).toString("latin1") === "GIF8";
  if (mime === "image/webp") return head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP";
  if (mime === "application/pdf") return head.subarray(0, 5).toString("latin1") === "%PDF-";
  return false;
}

async function evidenceForAi(evidence: Evidence[]): Promise<EvidenceForAi[]> {
  const storage = getServiceClient().storage.from(EVIDENCE_BUCKET);
  let total = 0;
  let images = 0;
  const out: EvidenceForAi[] = [];
  for (const file of evidence.filter((e) => e.submitted)) {
    const item: EvidenceForAi = { party: file.party, round: file.round, fileName: file.file_name, mimeType: file.mime_type };
    const readable =
      (IMAGE_TYPES.has(file.mime_type) && file.size_bytes <= MAX_IMAGE_BYTES && images < MAX_IMAGES) ||
      (file.mime_type === "application/pdf" && file.size_bytes <= MAX_PDF_BYTES);
    if (readable && total + file.size_bytes <= MAX_TOTAL_BYTES) {
      const { data } = await storage.download(file.storage_path);
      // Only send the AI a file that really is the size and type it claims to be (F22).
      // Anything else stays in the case for a person to open.
      const limit = file.mime_type === "application/pdf" ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
      if (data && data.size <= limit && total + data.size <= MAX_TOTAL_BYTES) {
        const bytes = Buffer.from(await data.arrayBuffer());
        if (looksLike(file.mime_type, bytes)) {
          item.base64 = bytes.toString("base64");
          total += bytes.length;
          if (IMAGE_TYPES.has(file.mime_type)) images += 1;
        }
      }
    }
    out.push(item);
  }
  return out;
}

function caseForAi(bundle: CaseBundle, roundsLeft = 0): CaseForAi {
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
    quotes: bundle.quotes.map((q) => ({
      price: formatBidPrice(q.price_from, q.price_to, bundle.brief.country_code),
      message: q.message,
      sentAt: q.created_at,
      automatic: q.source === "auto",
    })),
    followUps: bundle.questions.map((q) => ({ round: q.round, party: q.party, question: q.question, answer: q.answer })),
    roundsLeft,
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

/**
 * Weighs the case. If the AI needs more information and rounds are left, it
 * asks the sides follow-up questions and the case waits for their answers.
 * Otherwise it writes the recommended decision and hands the case to an admin.
 * Never throws.
 */
export async function runDeliberation(bundle: CaseBundle, options: { allowQuestions?: boolean } = {}): Promise<"asked" | "review"> {
  let patch: Partial<Dispute> = { status: "awaiting_review" };
  if (!hasDisputeAi()) {
    patch.ai_error = "The AI is not switched on (ANTHROPIC_API_KEY is missing). Decide this case by hand.";
  } else {
    try {
      const files = await evidenceForAi(bundle.evidence);
      const roundsLeft = options.allowQuestions === false ? 0 : Math.max(0, DISPUTE_RULES.maxInfoRounds - bundle.dispute.info_round);
      const result = await draftVerdict(caseForAi(bundle, roundsLeft), files);
      if (result.kind === "ask") {
        const asked = await startQuestionRound(bundle, result.questions, "ai").then(() => true).catch((error) => {
          console.error(`[disputes] could not ask questions on ${bundle.dispute.reference}:`, error);
          return false;
        });
        if (asked) return "asked";
        patch.ai_error = "The AI wanted to ask the sides more questions but they could not be sent. Re-run the AI or decide by hand.";
      } else {
        patch = { ...patch, ai_draft: result.draft, ai_error: null, public_summary: result.draft.public_summary };
      }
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
  return "review";
}

function dayText(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Asks one or both sides follow-up questions and emails them. Used by the AI and by admins. */
export async function startQuestionRound(
  bundle: CaseBundle,
  questions: { to: Party; question: string }[],
  askedBy: "ai" | "admin",
): Promise<void> {
  if (!questions.length) return;
  const d = bundle.dispute;
  const round = d.info_round + 1;
  const due = new Date(Date.now() + DISPUTE_RULES.infoDays * 86400000);
  const supabase = getServiceClient();
  const { error } = await supabase.from("dispute_questions").insert(
    questions.map((q) => ({ dispute_id: d.id, round, party: q.to, asked_by: askedBy, question: q.question })),
  );
  if (error) throw new Error(error.message);
  await updateDispute(d.id, { status: "awaiting_info", info_round: round, info_due_at: due.toISOString() });
  for (const party of ["claimant", "respondent"] as Party[]) {
    const mine = questions.filter((q) => q.to === party);
    if (!mine.length) continue;
    const token = await grantAccess(d.id, party, partyEmail(bundle, party));
    await notifyParty(
      bundle,
      party,
      `We need a little more information: case ${d.reference}`,
      [
        `Before we decide this case, we need you to answer ${mine.length === 1 ? "a question" : `${mine.length} questions`}:`,
        ...mine.map((q, i) => `${i + 1}. ${q.question}`),
        `You can also upload more evidence with your answers. Please answer by ${dayText(due)}. If you do not, the case is decided on the evidence we have.`,
      ],
      { label: "Answer the questions", token },
    );
  }
}

/** The questions this side still has to answer in the current round. */
export function openQuestions(bundle: CaseBundle, party: Party): Question[] {
  if (bundle.dispute.status !== "awaiting_info") return [];
  return bundle.questions.filter((q) => q.round === bundle.dispute.info_round && q.party === party && !q.answered_at);
}

/** Whether this side may answer follow-up questions right now. */
export function canAnswer(bundle: CaseBundle, party: Party): boolean {
  return openQuestions(bundle, party).length > 0;
}

/** How many evidence files this side may have in total at this stage. */
export function fileLimit(d: Dispute): number {
  return DISPUTE_RULES.maxFilesPerSide + d.info_round * DISPUTE_RULES.maxFilesPerRound;
}

/**
 * When every question in the round is answered, or its deadline has passed,
 * the case goes back to the AI. Guarded so it only happens once.
 */
export async function closeQuestionRound(disputeId: string, round: number): Promise<boolean> {
  const { data: claimed } = await getServiceClient()
    .from("disputes")
    .update({ status: "awaiting_review", info_due_at: null, updated_at: new Date().toISOString() })
    .eq("id", disputeId)
    .eq("status", "awaiting_info")
    .eq("info_round", round)
    .select("id");
  if (!claimed?.length) return false;
  const bundle = await loadCase(disputeId);
  if (!bundle) return false;
  const result = await runDeliberation(bundle);
  if (result === "review") {
    // Tell both sides the case is now with our team.
    for (const party of ["claimant", "respondent"] as Party[]) {
      const token = await grantAccess(disputeId, party, partyEmail(bundle, party)).catch(() => null);
      if (!token) continue;
      await notifyParty(
        bundle,
        party,
        `Your case is being decided: ${bundle.dispute.reference}`,
        ["Thank you. We have everything we need. A member of our team is now checking the AI's recommendation, and we will email you the decision."],
        { label: "View your case", token },
      ).catch(() => {});
    }
  }
  return true;
}

/** Marks this side's uploaded files as sent, dropping any upload that never finished. */
export async function confirmEvidence(disputeId: string, party: Party, ids: string[]): Promise<void> {
  const supabase = getServiceClient();
  const { data: rows, error: rowsError } = await supabase
    .from("dispute_evidence")
    .select("id, storage_path, submitted, size_bytes")
    .eq("dispute_id", disputeId)
    .eq("party", party)
    .eq("submitted", false);
  if (rowsError) throw new Error(`Could not read the evidence list: ${rowsError.message}`);
  const { data: stored, error: listError } = await supabase.storage
    .from(EVIDENCE_BUCKET)
    .list(`${disputeId}/${party}`, { limit: 200 });
  // A storage hiccup must never be read as "no files": stop, keep everything, and let the side try again.
  if (listError || !stored) throw new Error(`Could not check the uploaded files: ${listError?.message ?? "no answer"}`);
  const present = new Map(stored.map((o) => [`${disputeId}/${party}/${o.name}`, o]));
  const missing = (rows ?? []).filter((row) => ids.includes(row.id as string) && !present.has(row.storage_path as string));
  if (missing.length > 0) throw new Error(`${missing.length} chosen file(s) did not finish uploading`);
  // The size the browser declared is not trusted: use the size storage actually holds (F22).
  for (const row of rows ?? []) {
    if (!ids.includes(row.id as string)) continue;
    const realSize = Number((present.get(row.storage_path as string)?.metadata as { size?: number } | null)?.size ?? 0);
    if (realSize > DISPUTE_RULES.maxFileBytes) throw new Error("A file is larger than 50 MB");
    if (realSize > 0) row.size_bytes = realSize;
  }
  for (const row of rows ?? []) {
    if (ids.includes(row.id as string)) {
      const { error } = await supabase
        .from("dispute_evidence")
        .update({ submitted: true, ...(row.size_bytes ? { size_bytes: row.size_bytes } : {}) })
        .eq("id", row.id);
      if (error) throw new Error(`Could not save a file: ${error.message}`);
    } else {
      // Only files the side removed before sending are deleted.
      await supabase.storage.from(EVIDENCE_BUCKET).remove([row.storage_path as string]);
      await supabase.from("dispute_evidence").delete().eq("id", row.id);
    }
  }
}

/**
 * Cases where a side missed a deadline go to the AI on the evidence it has.
 * Runs when the admin page or a case page opens, and from /api/cron/disputes.
 */
export async function sweepOverdue(limit = 2): Promise<number> {
  const supabase = getServiceClient();
  const now = new Date().toISOString();
  const { data } = await supabase
    .from("disputes")
    .select("id")
    .eq("status", "awaiting_response")
    .lt("response_due_at", now)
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
  // Follow-up questions past their deadline.
  const { data: waiting, error } = await supabase
    .from("disputes")
    .select("id, info_round")
    .eq("status", "awaiting_info")
    .lt("info_due_at", now)
    .limit(limit);
  if (!error) {
    for (const row of waiting ?? []) {
      if (await closeQuestionRound(row.id as string, Number(row.info_round))) done += 1;
    }
  }
  return done;
}

/** True when this case has a deadline that has passed and should be swept. */
export function isOverdue(d: Dispute): boolean {
  const due = d.status === "awaiting_response" ? d.response_due_at : d.status === "awaiting_info" ? d.info_due_at : null;
  return Boolean(due && new Date(due) < new Date());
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
  if (target.pilotId) {
    query = query.eq("pilot_id", target.pilotId);
  } else {
    // Strikes are stored by canonical address; older rows hold the lowercased address.
    const raw = (target.clientEmail ?? "").trim().toLowerCase();
    query = query.in("client_email", Array.from(new Set([raw, canonicalEmail(raw)])));
  }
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
  const expires = addMonths(new Date(), DISPUTE_RULES.strikeMonths);
  const { error } = await getServiceClient()
    .from("strikes")
    .insert({
      dispute_id: bundle.dispute.id,
      party_type: party,
      pilot_id: party === "pilot" ? bundle.pilot.id : null,
      client_email: party === "client" ? canonicalEmail(bundle.brief.client_email) : null,
      reason,
      expires_at: expires.toISOString(),
    });
  // 23505: this case already gave this side a strike (one active strike per case, F15). Not an error.
  if (error && error.code !== "23505") throw new Error(error.message);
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

/** Whether this side may add evidence and send their statement right now. (Answers to questions: see canAnswer.) */
export function canSubmit(d: Dispute, party: Party): boolean {
  if (party === "claimant") return d.status === "draft";
  // The reply window closes at the deadline, even before the daily sweep has moved the case on.
  return (
    d.status === "awaiting_response" && (!d.response_due_at || Date.now() <= new Date(d.response_due_at).getTime())
  );
}

/** Whether this side may open a file. Each side sees its own files; the other side's once it is their turn or the case is decided. */
export function canSeeEvidence(d: Dispute, viewer: Party, file: Pick<Evidence, "party" | "submitted">): boolean {
  if (file.party === viewer) return true;
  if (!file.submitted) return false;
  if (viewer === "respondent") return d.status !== "draft";
  return d.status === "decided" || d.status === "appealed";
}
