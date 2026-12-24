/** The activity log (supabase/activity-log-2026-12-24.sql): labels and rules for reading it. */

export interface ActivityEntry {
  id: number;
  at: string;
  actor_type: string;
  actor_id: string | null;
  actor_name: string;
  action: "created" | "changed" | "removed" | "signed_in" | "reported";
  item_type: string;
  item_id: string | null;
  item_label: string | null;
  job_id: string | null;
  pilot_id: string | null;
  changes: Record<string, { before?: unknown; after?: unknown; hidden?: boolean }>;
}

export const ITEM_LABELS: Record<string, string> = {
  message: "Message sent elsewhere",
  radar_leads: "Job Radar post",
  radar_muse_sent: "Lead email to Muse",
  pending_client_jobs: "Found one-off job",
  vacancies: "Found full-time vacancy",
  job_matches: "Pilot matched to a job",
  job_call_sends: "Job email to a pilot",
  job_briefs: "Job request",
  bids: "Quote",
  job_rescues: "Extra pilot search for a job",
  job_reviews: "Client review",
  prospects: "Private pilot profile",
  pilots: "Pilot",
  pilot_access: "Pilot's private link",
  pilot_bid_rules: "Pilot's automatic quotes",
  pilot_media: "Pilot photo or video",
  client_accounts: "Client account",
  credit_ledger: "Credits",
  disputes: "Dispute",
  strikes: "Strike",
  admin_users: "Team member",
  agent_settings: "AI agent switch",
  handbook_entries: "Handbook",
  outreach_suppressions: "Do-not-contact list",
  sending_domains: "Sending domain",
  worker_reports: "Daily report",
};

/** What the AI Worker may read: its leads, jobs and pilots. No money, team, clients or disputes. */
export const AI_WORKER_ITEMS = [
  "message",
  "radar_leads",
  "radar_muse_sent",
  "pending_client_jobs",
  "vacancies",
  "job_matches",
  "job_call_sends",
  "job_briefs",
  "bids",
  "job_rescues",
  "prospects",
  "pilots",
  "pilot_bid_rules",
  "pilot_media",
  "outreach_suppressions",
];

/** Payment fields sit inside some job and quote entries. */
export function isMoneyField(field: string): boolean {
  return field.startsWith("credit");
}

export const ACTION_LABELS: Record<ActivityEntry["action"], string> = {
  created: "Added",
  changed: "Changed",
  removed: "Removed",
  signed_in: "Signed in",
  reported: "Reported",
};

export const CHANNELS = [
  "Facebook comment",
  "Facebook private message",
  "Facebook post",
  "Email",
  "LinkedIn",
  "Instagram",
  "Reddit",
  "Website contact form",
  "Other",
];

/** An email address or phone number, which must not go in the log. */
export function hasContactDetails(text: string): boolean {
  return /[^\s@]+@[^\s@]+\.[^\s@]+/.test(text) || /\+?\(?\d[\d\s().-]{7,}\d/.test(text);
}

export function fieldLabel(field: string): string {
  const words = field.replace(/_/g, " ").replace(/ sha256$| hash$/, "");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function showValue(value: unknown): string {
  if (value === undefined || value === null || value === "") return "empty";
  if (value === true) return "yes";
  if (value === false) return "no";
  return typeof value === "string" ? value : JSON.stringify(value);
}
