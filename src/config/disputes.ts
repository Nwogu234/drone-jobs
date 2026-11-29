/**
 * Dispute Lab rules. Change the numbers here and every page, email and the AI
 * prompt follow.
 */
export const DISPUTE_RULES = {
  /** Days the other side has to reply before the AI decides on the evidence it has. */
  responseDays: 7,
  /** Days either side has to appeal after a decision. */
  appealDays: 14,
  /** Active strikes that suspend an account. */
  strikesToSuspend: 3,
  /** A strike stops counting after this many months. */
  strikeMonths: 12,
  /** Evidence limits per side. */
  maxFilesPerSide: 10,
  maxFileBytes: 50 * 1024 * 1024,
  maxStatementChars: 6000,
  /** Days a side has to answer the AI's follow-up questions. */
  infoDays: 5,
  /** Rounds of follow-up questions the AI may ask before it must recommend a decision. */
  maxInfoRounds: 4,
  /** Extra files each side may add with each round of answers. */
  maxFilesPerRound: 5,
  maxAnswerChars: 3000,
} as const;

export const DISPUTE_CATEGORIES = [
  { value: "payment_not_received", label: "I was not paid, or only paid part of the price", who: "pilot" },
  { value: "work_not_done", label: "The pilot took payment but did not do the job", who: "client" },
  { value: "poor_quality", label: "The work was poor or not what we agreed", who: "client" },
  { value: "no_show", label: "The other side did not turn up", who: "both" },
  { value: "scam", label: "I think this is a scam or fake job", who: "both" },
  { value: "conduct", label: "Unsafe, rude or unprofessional behaviour", who: "both" },
  { value: "other", label: "Something else", who: "both" },
] as const;

export type DisputeCategory = (typeof DISPUTE_CATEGORIES)[number]["value"];

export function categoryLabel(value: string): string {
  return DISPUTE_CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

/** Short neutral name for the public gallery. */
export const CATEGORY_SHORT: Record<string, string> = {
  payment_not_received: "Payment not received",
  work_not_done: "Paid, work not done",
  poor_quality: "Quality of work",
  no_show: "No-show",
  scam: "Suspected scam",
  conduct: "Conduct",
  other: "Other",
};

export const OUTCOME_LABELS: Record<string, string> = {
  claimant: "In favour of the person who raised it",
  respondent: "In favour of the other side",
  split: "Both sides partly at fault",
  insufficient: "Not enough evidence to decide",
};

export const EVIDENCE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "application/pdf",
] as const;

export const EVIDENCE_BUCKET = "dispute-evidence";

/** Plain-words policy shown on the Dispute Lab pages. */
export const STRIKE_POLICY = [
  `Strike 1 is a warning. Strike 2 is a final warning.`,
  `${DISPUTE_RULES.strikesToSuspend} strikes within ${DISPUTE_RULES.strikeMonths} months suspends the account: a pilot is hidden from the directory and gets no new jobs, and a client can no longer post jobs.`,
  `A strike stops counting after ${DISPUTE_RULES.strikeMonths} months. A strike removed on appeal never counts.`,
];
