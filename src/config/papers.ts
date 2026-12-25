import type { MarketCode } from "@/config/markets";

/**
 * Certificate and insurance details a pilot can add to their profile. All of it
 * is optional: nothing here is ever needed to join, be listed or quote.
 */
export const PAPERS_BUCKET = "pilot-papers";
export const MAX_PROOF_BYTES = 10 * 1024 * 1024;

/** File types the private store accepts, and the ending each is saved with. */
export const PROOF_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

/** What the operator certificate is called in each country. */
export const CERTIFICATE_HINT: Record<MarketCode, string> = {
  uk: "Your CAA Operational Authorisation number. Leave it blank if your work does not need one.",
  ca: "Your RPAS Operator Certificate number. Leave it blank if your work does not need one.",
  au: "Your ReOC number, or that of the ReOC holder you fly under. Leave it blank if your work does not need one.",
  ie: "Your IAA operational authorisation number. Leave it blank if your work does not need one.",
  ae: "Your GCAA or DCAA operator permit number.",
  za: "Your ROC number, or that of the ROC holder you fly under.",
  de: "Your operational authorisation number. Leave it blank if your work does not need one.",
  ng: "Your ROC number, or that of the ROC holder you fly under.",
  us: "Most US work flies under your Part 107 certificate, so you can leave this blank.",
};

/**
 * Countries where paid work normally runs under an operator certificate. Only
 * there does a missing one count against "your profile is complete".
 */
export const CERTIFICATE_EXPECTED: readonly MarketCode[] = ["ae", "ng", "za"];

/** What the pilot's desk shows and edits. */
export interface PapersDraft {
  certificateNumber: string;
  certificateHolder: string;
  insurer: string;
  /** YYYY-MM-DD, or empty. */
  insuranceExpiresOn: string;
  proofName: string | null;
  shareProof: boolean;
}

/** Yes or no answers for the public profile. */
export interface PaperLabels {
  hasCertificate: boolean;
  hasInsuranceProof: boolean;
}
