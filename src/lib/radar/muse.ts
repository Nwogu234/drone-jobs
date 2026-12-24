import Anthropic from "@anthropic-ai/sdk";
import { absoluteUrl } from "@/config/site";
import { sendEmail, type EmailMessage } from "@/lib/email";
import type { RadarLead } from "@/lib/radar/types";
import { getServiceClient } from "@/lib/supabase";
import { escapeHtml } from "@/lib/validation";
import { checkLink, textFingerprint, type LinkCheck } from "@/lib/radar/verify";

/**
 * Job Radar -> Muse bridge.
 *
 * Emails each high-confidence lead, one email per lead, to the mailbox in
 * RADAR_MUSE_EMAIL, in the format the Muse assistant asked for. Muse checks
 * the post, drafts a reply and asks Clemence before posting anything. This
 * file only sends emails: it never posts, comments or messages anyone.
 *
 * Since 17 Dec 2026 (Muse audited all 49 emailed leads and could reply to
 * none) a lead is only emailed when the server has checked it for real: see
 * verify.ts. Facebook and other log-in-walled sites cannot be checked, so they
 * are never emailed; they stay in the admin radar queue.
 *
 * Honesty rules: every field is filled only from what the radar actually has.
 * Anything it cannot know says "not stated" or "unknown", and a Google Alerts
 * snippet is labelled as a snippet, never passed off as the full post.
 */

/** Radar score for the "High" label. */
export const MUSE_HIGH_CONFIDENCE = 80;
/**
 * Lowest radar score that is emailed (the radar's own keep line). Leads from 50
 * to 79 go out as "Medium". Every lead must still pass the second hire-intent
 * check. Lowered from 80 on 15 Dec 2026: web-search finds often have only a
 * title (no post text), so the radar never scores them 80+, and none reached Muse.
 */
export const MUSE_MIN_CONFIDENCE = 50;
/** Only leads the radar found in this many hours are sent, so old finds are never blasted. */
export const MUSE_LOOKBACK_HOURS = 48;
/** Most lead emails in one run. */
export const MUSE_MAX_PER_RUN = 10;
/** A post older than this (by a date the server confirmed) is not emailed. */
export const MUSE_MAX_POST_AGE_DAYS = 14;

const MODEL = process.env.RADAR_MODEL || "claude-opus-5-5";
const NOT_STATED = "not stated";

export type MuseLead = Pick<
  RadarLead,
  "id" | "found_at" | "source" | "url" | "author" | "title" | "body" | "posted_at" | "confidence" | "location" | "reason" | "status"
> & { external_id?: string | null };

/** Where a "web" lead came from: Google Alerts ids are tags, web-search (Brave) ids are the result's link. */
export function webOrigin(lead: Pick<MuseLead, "source" | "external_id">): "alerts" | "search" | null {
  if (lead.source !== "web") return null;
  return /^https?:\/\//.test(lead.external_id ?? "") ? "search" : "alerts";
}

/** Text a site shows to logged-out visitors instead of the post (Facebook's log-in page, cookie walls). */
const NO_POST_TEXT =
  /^(popular groups · find communities for you|log in or sign up|see posts, photos and more on facebook|you must log in|this content isn't available|we use cookies)/i;

/** True when the stored text is a site's log-in or cookie page, not the post. */
export function isPageBoilerplate(body: string): boolean {
  return NO_POST_TEXT.test(body.trim());
}

/** The mailbox Muse reads, or null when the feature is switched off. */
export function museAddress(): string | null {
  const value = (process.env.RADAR_MUSE_EMAIL ?? "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : null;
}

/** Same post, same key: drops tracking bits, "www.", "m.", the #part and a trailing slash. */
export function normalizePostUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const host = u.hostname.toLowerCase().replace(/^(www|m|mobile|old|new)\./, "");
    const keep = new URLSearchParams();
    // Some sites keep the post id in the query string; keep those, drop the rest.
    for (const name of ["v", "story_fbid", "id", "p", "fbid", "t", "set"]) {
      const value = u.searchParams.get(name);
      if (value) keep.set(name, value);
    }
    const path = u.pathname.replace(/\/+$/, "") || "/";
    const query = keep.toString();
    return `https://${host}${path}${query ? `?${query}` : ""}`;
  } catch {
    return null;
  }
}

const PLATFORMS: [RegExp, string][] = [
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$/, "Facebook"],
  [/(^|\.)reddit\.com$/, "Reddit"],
  [/(^|\.)bsky\.app$/, "Bluesky"],
  [/(^|\.)nextdoor\.(com|co\.uk)$/, "Nextdoor"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)linkedin\.com$/, "LinkedIn"],
  [/(^|\.)(x|twitter)\.com$/, "X (Twitter)"],
  [/(^|\.)threads\.(net|com)$/, "Threads"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)quora\.com$/, "Quora"],
];

/** Which site the post is on, from its link. */
export function platformFor(url: string | null, source: RadarLead["source"]): string {
  if (source === "reddit") return "Reddit";
  if (source === "bluesky") return "Bluesky";
  try {
    const host = new URL(url ?? "").hostname.toLowerCase().replace(/^www\./, "");
    return PLATFORMS.find(([pattern]) => pattern.test(host))?.[1] ?? host;
  } catch {
    return source === "manual" ? "Pasted by the team (site not known)" : "unknown";
  }
}

/** Author, page or group: only what the link or the source itself shows. */
export function whereFor(lead: Pick<MuseLead, "url" | "author" | "source">): string {
  if (lead.source === "reddit" || lead.source === "bluesky") return lead.author || "unknown";
  try {
    const u = new URL(lead.url ?? "");
    const parts = u.pathname.split("/").filter(Boolean);
    const host = u.hostname.toLowerCase().replace(/^(www|m)\./, "");
    if (host.endsWith("facebook.com")) {
      if (parts[0] === "groups" && parts[1]) return `Facebook group ${parts[1]} (group name not in the radar's data; see the post)`;
      if (parts[1] === "posts" && parts[0]) return `Facebook page/profile "${parts[0]}" (from the link)`;
    }
    if (host.endsWith("reddit.com") && parts[0] === "r" && parts[1]) return `r/${parts[1]} (poster's username not in the radar's data)`;
  } catch {
    /* fall through */
  }
  if (lead.source === "manual" && lead.author) return `${lead.author} (as noted by the team member who pasted it)`;
  return "unknown";
}

function formatUtc(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** When it was posted: the real time where the source gives one, otherwise says so. */
export function postedAtFor(lead: Pick<MuseLead, "source" | "posted_at" | "external_id">): string {
  if ((lead.source === "reddit" || lead.source === "bluesky") && lead.posted_at) return formatUtc(lead.posted_at);
  const origin = webOrigin(lead);
  if (origin === "alerts" && lead.posted_at) {
    return `not known (Google Alerts reported it ${formatUtc(lead.posted_at)}; the post itself may be older)`;
  }
  if (origin === "search" && lead.posted_at) {
    return `about ${formatUtc(lead.posted_at)} (the search engine's estimate; confirm on the post)`;
  }
  if (origin === "search") {
    return "NOT KNOWN: the web search gave no date, so this post may be weeks, months or years old. Check the date first";
  }
  return "not known";
}

/** True when nobody knows roughly when the post was made, so it may be very old. */
export function dateUnknown(lead: Pick<MuseLead, "source" | "posted_at" | "external_id">): boolean {
  return webOrigin(lead) === "search" && !lead.posted_at;
}

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·", hellip: "…", ndash: "–", mdash: "—" };

/** Feeds sometimes leave HTML codes like &middot; in the text; show them as the characters the post shows. */
export function decodeLeftovers(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return ENTITY[code.toLowerCase()] ?? match;
  });
}

/** Replies: the radar cannot open the post, but Google's snippet sometimes shows a comment count. */
export function repliesFor(lead: Pick<MuseLead, "source" | "body">): string {
  const count = lead.source === "web" ? lead.body.match(/\b(\d{1,5})\s+comments?\b/i)?.[1] : undefined;
  const seen = count
    ? `snippet showed "${count} comment${count === "1" ? "" : "s"}" when Google found it (may be more now)`
    : "count unknown (the radar cannot see comments on the post)";
  return `${seen}; whether anyone already offered a drone or a marketplace: unknown, check when you open the post`;
}

/** The post text. A Google Alerts snippet is labelled as a snippet, never passed off as the full post. */
export function postTextFor(lead: Pick<MuseLead, "source" | "title" | "body" | "external_id" | "url">): string {
  if (lead.source === "web" && isPageBoilerplate(lead.body)) {
    return [
      "NO POST TEXT. The web search result only gave the page title; the page text it returned is the site's log-in page, not the post. Open the post link for the real text.",
      lead.title ? `Search result title, word for word: "${decodeLeftovers(lead.title)}"` : null,
    ]
      .filter(Boolean)
      .join("\n");
  }
  if (webOrigin(lead) === "search") {
    return [
      "FULL POST TEXT NOT AVAILABLE. The radar only receives the web search result, not the post itself. Below is exactly what the search showed, word for word. Open the post link for the real text.",
      lead.title ? `Search result title: "${decodeLeftovers(lead.title)}"` : null,
      `Search snippet: "${decodeLeftovers(lead.body)}"`,
    ]
      .filter(Boolean)
      .join("\n");
  }
  if (lead.source === "web") {
    const facebook = /facebook\.com/i.test(lead.url ?? "") ? " (Facebook groups need a login to read)" : "";
    const lines = [
      `FULL POST TEXT NOT AVAILABLE. The radar only receives Google Alerts' search result, not the post itself${facebook}. Below is exactly what Google showed, word for word. Open the post link for the real text.`,
      lead.title ? `Google result title: "${decodeLeftovers(lead.title)}"` : null,
      `Google snippet: "${decodeLeftovers(lead.body)}"`,
    ];
    return lines.filter(Boolean).join("\n");
  }
  if (lead.source === "manual") return `"${lead.body}"\n(pasted by our team from the post)`;
  return [lead.title ? `Title: "${lead.title}"` : null, `"${lead.body}"`].filter(Boolean).join("\n");
}

// ---------------------------------------------------------------------------
// Intent re-check: decides the skip categories and pulls out only stated facts
// ---------------------------------------------------------------------------

export const MUSE_CATEGORIES = [
  "hire_request",
  "hobby_chat",
  "selling_drones",
  "pilot_advertising",
  "news",
  "already_resolved",
  "stale",
  "job_vacancy",
  "unclear",
] as const;
export type MuseCategory = (typeof MUSE_CATEGORIES)[number];

export type MusePaid = "paid" | "unpaid" | "not stated";

export interface MuseCheck {
  category: MuseCategory;
  clearIntent: boolean;
  /** True when the title and the text describe the same request (a search page can mix two posts). */
  sameRequest: boolean;
  paid: MusePaid;
  /** The words that show it is paid or unpaid, or "not stated". */
  paidQuote: string;
  jobSummary: string;
  jobNeeded: string;
  intentSignals: string;
  urgency: string;
  budget: string;
  contact: string;
  note: string;
}

const CHECK_PROMPT = `You check leads for Hire a Drone, a marketplace that matches people with licensed local drone pilots. You get one public post (sometimes only a search engine's title and snippet of it). Decide what it is and pull out only facts the text states. A search snippet can mix the post with other things on the same page (commenters' names, reaction and comment counts, other people's replies or offers): judge what the author asked for, and never treat a commenter's words as the author's.

category:
- hire_request: the author (a person or business) wants someone to do drone work for them now: hire, book, get quotes, or be recommended a pilot.
- hobby_chat: flying their own drone, buying advice, rules questions, general drone talk.
- selling_drones: selling or renting out drones or gear, ads for products.
- pilot_advertising: a pilot or company offering their own drone services.
- news: news, articles, press releases, blog posts.
- already_resolved: the text says the job is filled, found, sorted or closed, or someone says they booked a pilot.
- stale: the post date is more than ${MUSE_MAX_POST_AGE_DAYS} days before today, or the date or event it needs the drone for has already passed, or the text shows its age as weeks/months/years (e.g. "15w", "2y").
- job_vacancy: an employer advertising a salaried job opening (not a one-off job).
- unclear: not enough text to tell.

clear_intent is true only when category is hire_request AND the text itself plainly shows the author wants the work done (not a guess).

same_request: false when the title and the text clearly describe different requests (different place, different job), which happens when a search result mixes several posts on one page; true otherwise.

paid: "unpaid" when the text says it is unpaid, free, voluntary, for exposure, a favour, a student or school project with no fee, or a collab; "paid" when it states a fee, budget, rate or "paid"; otherwise "not stated". paid_quote: the exact words that show it, or "".

job_summary: at most 8 words for an email subject, e.g. "Thermal drone pilot for search".
job_needed: one sentence on the work they want, using only what the text says.
intent_signals: one sentence on why this is a hire request, quoting the key words from the text in double quotes.
urgency_quote, budget_quote, contact_quote: copy the exact words from the text that state a date/deadline/urgency, a budget or price, and how to contact them (comment, DM, message me, email, phone). Copy them character for character. Use "" when the text does not state it. Never guess, never paraphrase, never fill in a phone number or email that is not in the text.
note: one short sentence for the team if something is off (e.g. the title and snippet disagree on the location), else "".`;

const CHECK_SCHEMA = {
  type: "object",
  properties: {
    category: { type: "string", enum: [...MUSE_CATEGORIES] },
    clear_intent: { type: "boolean" },
    same_request: { type: "boolean" },
    paid: { type: "string", enum: ["paid", "unpaid", "not stated"] },
    paid_quote: { type: "string" },
    job_summary: { type: "string" },
    job_needed: { type: "string" },
    intent_signals: { type: "string" },
    urgency_quote: { type: "string" },
    budget_quote: { type: "string" },
    contact_quote: { type: "string" },
    note: { type: "string" },
  },
  required: [
    "category",
    "clear_intent",
    "same_request",
    "paid",
    "paid_quote",
    "job_summary",
    "job_needed",
    "intent_signals",
    "urgency_quote",
    "budget_quote",
    "contact_quote",
    "note",
  ],
  additionalProperties: false,
} as const;

function squash(value: string): string {
  return value
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/** Keeps a quote only if those exact words are in the post; otherwise "not stated". */
export function statedOnly(quote: string, text: string): string {
  const q = quote.trim().replace(/^["']|["']$/g, "").trim();
  if (!q) return NOT_STATED;
  return squash(text).includes(squash(q)) ? `"${q}" (from the post)` : NOT_STATED;
}

function leadText(lead: Pick<MuseLead, "title" | "body">, pageText = ""): string {
  const body = isPageBoilerplate(lead.body) ? "" : lead.body;
  return decodeLeftovers([lead.title, body, pageText].filter(Boolean).join("\n"));
}

let client: Anthropic | null = null;
function getClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 45_000 });
  return client;
}

/** Turns the model's raw answer into a checked result: quotes not found in the post become "not stated". */
export function toMuseCheck(raw: Record<string, unknown>, lead: Pick<MuseLead, "title" | "body">, pageText = ""): MuseCheck {
  const text = leadText(lead, pageText);
  const str = (key: string) => (typeof raw[key] === "string" ? (raw[key] as string).trim() : "");
  const category = (MUSE_CATEGORIES as readonly string[]).includes(str("category")) ? (str("category") as MuseCategory) : "unclear";
  return {
    category,
    clearIntent: category === "hire_request" && raw.clear_intent === true,
    sameRequest: raw.same_request !== false,
    paid: raw.paid === "paid" || raw.paid === "unpaid" ? raw.paid : NOT_STATED,
    paidQuote: statedOnly(str("paid_quote"), text),
    jobSummary: str("job_summary").slice(0, 70),
    jobNeeded: str("job_needed").slice(0, 400) || NOT_STATED,
    intentSignals: str("intent_signals").slice(0, 400),
    urgency: statedOnly(str("urgency_quote"), text),
    budget: statedOnly(str("budget_quote"), text),
    contact: statedOnly(str("contact_quote"), text),
    note: str("note").slice(0, 300),
  };
}

async function checkLead(lead: MuseLead, verified: Verified): Promise<MuseCheck | null> {
  const anthropic = getClient();
  if (!anthropic) return null;
  const kind =
    lead.source === "web"
      ? isPageBoilerplate(lead.body)
        ? "Search engine result title only (the page text was a log-in page, so judge the title)"
        : "Search engine title and snippet"
      : "Post text";
  const page = verified.pageText ? `\nText of the page the link opens (opened by our server just now):\n${verified.pageText.slice(0, 6000)}` : "";
  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 3000,
    system: CHECK_PROMPT,
    output_config: { effort: "low", format: { type: "json_schema", schema: CHECK_SCHEMA } },
    messages: [
      {
        role: "user",
        content: `<post>\nToday: ${new Date().toISOString().slice(0, 10)}\nPost date: ${verified.postedAt ? `${verified.postedAt.slice(0, 10)} (${verified.dateSource})` : "not known"}\nLink: ${lead.url}\n${kind}:\n${leadText(lead).slice(0, 3000)}${page}\n</post>`,
      },
    ],
  });
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return null;
  const block = response.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") return null;
  return toMuseCheck(JSON.parse(block.text) as Record<string, unknown>, lead, verified.pageText);
}

/** What the server confirmed about a lead before the email. */
export interface Verified {
  postedAt: string | null;
  dateSource: string;
  pageText: string;
  checked: string;
  /** Things Muse must check first (old post, no date, not checked, unpaid...). */
  warnings: string[];
}

/**
 * Turns a link check into a send/skip decision. Since 24 Dec 2026 (Clemence:
 * "from now all send all leads to muse") only a link that is confirmed gone is
 * dropped; everything the server could not confirm is sent with a warning.
 */
export function verifiedFrom(
  link: LinkCheck,
  lead: Pick<MuseLead, "source" | "posted_at" | "external_id">,
  now = Date.now(),
): { ok: true; verified: Verified } | { ok: false; retry: boolean; reason: string } {
  if (link.status === "retry") return { ok: false, retry: true, reason: link.reason };
  if (link.status === "reject") return { ok: false, retry: false, reason: link.reason };
  const warnings: string[] = [];
  let postedAt = link.status === "ok" ? link.postedAt : null;
  let dateSource = link.status === "ok" ? link.dateSource : "";
  if (!postedAt && webOrigin(lead) === "search" && lead.posted_at) {
    postedAt = lead.posted_at;
    dateSource = "the search engine's page date (an estimate)";
  }
  if (!postedAt && lead.source !== "web" && lead.posted_at) {
    postedAt = lead.posted_at;
    dateSource = "the platform's post time";
  }
  if (link.status === "unverified") warnings.push(`NOT CHECKED: ${link.reason}.`);
  if (!postedAt) {
    warnings.push(
      webOrigin(lead) === "alerts" && lead.posted_at
        ? `POST DATE NOT KNOWN: Google Alerts found it ${formatUtc(lead.posted_at)}, but the post may be much older.`
        : "POST DATE NOT KNOWN: it may be weeks, months or years old.",
    );
  } else {
    const ageDays = (now - new Date(postedAt).getTime()) / 86_400_000;
    if (ageDays > MUSE_MAX_POST_AGE_DAYS) warnings.push(`OLD POST: posted ${Math.floor(ageDays)} days ago (${postedAt.slice(0, 10)}, ${dateSource}).`);
  }
  return {
    ok: true,
    verified: {
      postedAt,
      dateSource,
      pageText: link.status === "ok" ? link.pageText : "",
      checked: link.status === "ok" ? link.checked : "Not checked by the server (see the warning at the top).",
      warnings,
    },
  };
}

// ---------------------------------------------------------------------------
// The email
// ---------------------------------------------------------------------------

/** The email for one lead, in exactly the format Muse asked for. */
export function museEmail(lead: MuseLead, check: MuseCheck, to: string, verified: Verified): EmailMessage {
  const platform = platformFor(lead.url, lead.source);
  const location = lead.location?.trim() || null;
  const summary = (check.jobSummary || lead.title || "Drone job").replace(/\s+/g, " ").slice(0, 70);
  const subject = `[JOB RADAR] ${platform} — ${location ?? "Location unknown"} — ${summary}`;

  const posted = verified.postedAt ? `${formatUtc(verified.postedAt)} (${verified.dateSource})` : postedAtFor(lead);
  const paid =
    check.paid === "paid"
      ? `Paid${check.paidQuote !== NOT_STATED ? `: ${check.paidQuote}` : ""}`
      : "Not stated in the post (ask before quoting)";
  const summaryLines: [string, string][] = [
    ["Need", check.jobNeeded],
    ["Post date", posted],
    ["Location", location ?? NOT_STATED],
    ["Paid or unpaid", paid],
  ];
  const fields: [string, string][] = [
    ["Platform", platform],
    ["Post URL", lead.url ?? ""],
    ["Author/Page/Group", whereFor(lead)],
    ["Posted at", posted],
    ["Location", location ? `${location} (radar's reading of the post text; confirm on the post)` : NOT_STATED],
    ["Job needed", check.jobNeeded],
    [
      "Exact post text",
      verified.pageText && platform === "Facebook"
        ? `From the post itself (the server opened the link, not logged in), word for word:\n"${verified.pageText.trim()}"`
        : postTextFor(lead),
    ],
    ["Intent signals", check.intentSignals || lead.reason || NOT_STATED],
    ["Urgency/deadline", check.urgency],
    ["Budget mentioned", check.budget],
    ["Paid or unpaid", paid],
    ["Existing replies/competition", repliesFor(lead)],
    ["Contact preference stated in post", check.contact],
    [
      "Radar confidence",
      lead.confidence >= MUSE_HIGH_CONFIDENCE
        ? `High (score ${lead.confidence}/100; High means ${MUSE_HIGH_CONFIDENCE}+ and it passed a second check for clear hire intent)`
        : `Medium (score ${lead.confidence}/100; passed the second check for clear hire intent, but the radar is less sure${
            isPageBoilerplate(lead.body) ? ": it only had the title to go on" : ""
          })`,
    ],
    ["Checks done", `${verified.checked} Same link and same text not sent before.`],
  ];
  const extra: [string, string][] = [
    ["Radar note", check.note],
    ["Found by radar", formatUtc(lead.found_at)],
    ["Lead ID", lead.id],
    ["Admin queue", absoluteUrl("/admin/radar")],
  ];

  const warnings = verified.warnings;
  const text = [
    ...(warnings.length ? ["CHECK FIRST:", ...warnings.map((w) => `* ${w}`), ""] : []),
    ...summaryLines.map(([label, value]) => `${label}: ${value}`),
    "",
    ...fields.map(([label, value]) => `- ${label}: ${value}`),
    "",
    "---",
    ...extra.filter(([, v]) => v).map(([label, value]) => `${label}: ${value}`),
    "Sent automatically by the Hire a Drone Job Radar. One email per lead. Nothing has been posted.",
  ].join("\n");

  const row = ([label, value]: [string, string]) =>
    `<li><strong>${escapeHtml(label)}:</strong> ${
      label === "Post URL" && value
        ? `<a href="${escapeHtml(value)}">${escapeHtml(value)}</a>`
        : escapeHtml(value).replace(/\n/g, "<br>")
    }</li>`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#111">
${warnings.length ? `<p style="background:#fff4d6;padding:8px;border-radius:4px"><strong>CHECK FIRST:</strong><br>${warnings.map((w) => escapeHtml(w)).join("<br>")}</p>` : ""}
<p style="background:#eef6ff;padding:8px;border-radius:4px">${summaryLines
    .map(([l, v]) => `<strong>${escapeHtml(l)}:</strong> ${escapeHtml(v)}`)
    .join("<br>")}</p>
<ul style="padding-left:18px">${fields.map(row).join("")}</ul>
<hr style="border:none;border-top:1px solid #ddd">
<p style="color:#666;font-size:12px">${extra
    .filter(([, v]) => v)
    .map(([l, v]) => `${escapeHtml(l)}: ${escapeHtml(v)}`)
    .join("<br>")}<br>Sent automatically by the Hire a Drone Job Radar. One email per lead. Nothing has been posted.</p>
</div>`;

  return { to, subject, text, html };
}

// ---------------------------------------------------------------------------
// The run
// ---------------------------------------------------------------------------

export interface MuseRunResult {
  enabled: boolean;
  considered: number;
  sent: number;
  skipped: number;
  notes: string[];
}

function missingTable(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (error.code === "42P01" || error.code === "PGRST205" || /radar_muse_sent/.test(error.message ?? "")));
}

/**
 * Emails new high-confidence leads to Muse. Safe to call often: each post link
 * is claimed in radar_muse_sent before its email goes out, so it is never sent
 * twice, even when two runs overlap. Does nothing while RADAR_MUSE_EMAIL is unset.
 */
export async function sendMuseLeads(limit = MUSE_MAX_PER_RUN): Promise<MuseRunResult> {
  const result: MuseRunResult = { enabled: false, considered: 0, sent: 0, skipped: 0, notes: [] };
  const to = museAddress();
  if (!to) return result;
  result.enabled = true;
  if (!process.env.RESEND_API_KEY) {
    result.notes.push("Muse emails: RESEND_API_KEY is not set, nothing sent.");
    return result;
  }
  if (!getClient()) {
    result.notes.push("Muse emails: ANTHROPIC_API_KEY is not set, so leads cannot be re-checked; nothing sent.");
    return result;
  }

  const supabase = getServiceClient();
  const since = new Date(Date.now() - MUSE_LOOKBACK_HOURS * 3_600_000).toISOString();
  const { data: leads, error } = await supabase
    .from("radar_leads")
    .select("id, found_at, source, external_id, url, author, title, body, posted_at, confidence, location, reason, status")
    .eq("status", "new")
    .gte("confidence", MUSE_MIN_CONFIDENCE)
    .gte("found_at", since)
    .not("url", "is", null)
    .order("found_at", { ascending: true })
    .limit(100);
  if (error) {
    result.notes.push(`Muse emails: could not read leads (${error.message}).`);
    return result;
  }

  // One candidate per cleaned-up link, then leave out links already handled.
  const byUrl = new Map<string, MuseLead>();
  for (const lead of (leads ?? []) as MuseLead[]) {
    const key = normalizePostUrl(lead.url);
    if (key && !byUrl.has(key)) byUrl.set(key, lead);
  }
  const keys = Array.from(byUrl.keys());
  for (let i = 0; i < keys.length; i += 100) {
    const { data: done, error: readError } = await supabase
      .from("radar_muse_sent")
      .select("post_url")
      .in("post_url", keys.slice(i, i + 100));
    if (readError) {
      result.notes.push(
        missingTable(readError)
          ? "Muse emails: the radar_muse_sent table is missing. Run supabase/radar-muse-2026-12-14.sql in the SQL editor."
          : `Muse emails: could not check sent links (${readError.message}).`,
      );
      return result;
    }
    for (const row of done ?? []) byUrl.delete(row.post_url as string);
  }

  const skip = async (postUrl: string, lead: MuseLead, note: string, count = true) => {
    // Remembered so the same link is not checked or sent later.
    await supabase
      .from("radar_muse_sent")
      .upsert({ post_url: postUrl, lead_id: lead.id, status: "skipped", note: note.slice(0, 500) }, { onConflict: "post_url", ignoreDuplicates: true });
    if (count) result.skipped += 1;
  };

  // Cheap checks (link, date, same text) do not count towards the limit; only re-checks and emails do.
  for (const [postUrl, lead] of Array.from(byUrl.entries())) {
    if (result.considered >= limit) break;

    const fingerprint = textFingerprint(isPageBoilerplate(lead.body) ? "" : decodeLeftovers(lead.body));
    if (fingerprint) {
      const { data: seen } = await supabase.from("radar_muse_sent").select("post_url").eq("post_url", fingerprint).maybeSingle();
      if (seen) {
        await skip(postUrl, lead, "duplicate: the same text was already sent or turned down under another link");
        continue;
      }
    }

    let link: LinkCheck;
    try {
      link = await checkLink(lead.url ?? "", lead.title ? decodeLeftovers(lead.title) : null);
    } catch (linkError) {
      link = { status: "retry", reason: linkError instanceof Error ? linkError.message : "error" };
    }
    const gate = verifiedFrom(link, lead);
    if (!gate.ok) {
      if (gate.retry) result.notes.push(`Muse emails: could not check ${postUrl} (${gate.reason}); will retry next run.`);
      else await skip(postUrl, lead, `not verifiable: ${gate.reason}`);
      continue;
    }

    result.considered += 1;
    let check: MuseCheck | null = null;
    try {
      check = await checkLead(lead, gate.verified);
    } catch (checkError) {
      result.notes.push(`Muse emails: re-check failed for ${postUrl} (${checkError instanceof Error ? checkError.message : "error"}); will retry next run.`);
      continue;
    }
    if (!check) {
      result.notes.push(`Muse emails: re-check gave no answer for ${postUrl}; will retry next run.`);
      continue;
    }

    // Only leads that are clearly not someone wanting drone work done are held back.
    const why = check.clearIntent || check.category === "stale" || check.category === "unclear" ? null : check.category;
    if (!why) {
      if (check.category === "stale") gate.verified.warnings.push("OLD OR PAST: the text suggests the date or event has passed.");
      if (!check.sameRequest) gate.verified.warnings.push("MIXED: the title and the text seem to describe different requests, so the link may open another post.");
      if (check.paid === "unpaid") gate.verified.warnings.push(`UNPAID: the post says so${check.paidQuote !== NOT_STATED ? ` (${check.paidQuote})` : ""}.`);
      if (check.category === "unclear") gate.verified.warnings.push("UNCLEAR: too little text to be sure it is a job.");
    }
    if (why) {
      await skip(postUrl, lead, `${why}${check.note ? `: ${check.note}` : ""}`);
      if (fingerprint) await skip(fingerprint, lead, `text of ${postUrl}: ${why}`, false);
      continue;
    }

    const message = museEmail(lead, check, to, gate.verified);
    // Claim the link first; if another run already claimed it, do not send.
    const { data: claimed, error: claimError } = await supabase
      .from("radar_muse_sent")
      .upsert(
        { post_url: postUrl, lead_id: lead.id, status: "sending", sent_to: to, subject: message.subject.slice(0, 300) },
        { onConflict: "post_url", ignoreDuplicates: true },
      )
      .select("post_url");
    if (claimError) {
      result.notes.push(`Muse emails: could not record ${postUrl} (${claimError.message}); not sent.`);
      continue;
    }
    if (!claimed || claimed.length === 0) continue;

    const outcome = await sendEmail(message);
    if (outcome.ok) {
      await supabase.from("radar_muse_sent").update({ status: "sent" }).eq("post_url", postUrl);
      if (fingerprint) {
        await supabase
          .from("radar_muse_sent")
          .upsert(
            { post_url: fingerprint, lead_id: lead.id, status: "sent", sent_to: to, note: `same text as ${postUrl}` },
            { onConflict: "post_url", ignoreDuplicates: true },
          );
      }
      result.sent += 1;
    } else {
      // Release the claim so the next run can try again.
      await supabase.from("radar_muse_sent").delete().eq("post_url", postUrl).eq("status", "sending");
      result.notes.push(`Muse emails: sending failed for ${postUrl} (${outcome.error}); will retry next run.`);
    }
  }
  if (result.sent || result.skipped) {
    result.notes.push(`Muse emails: sent ${result.sent}, held back ${result.skipped} (could not be verified, stale, unpaid, duplicate or not a clear hire).`);
  }
  return result;
}

/** For the scan routes: never lets a Muse problem break a scan. */
export async function sendMuseLeadsSafely(limit = MUSE_MAX_PER_RUN): Promise<MuseRunResult | { error: string }> {
  try {
    return await sendMuseLeads(limit);
  } catch (error) {
    console.error("Muse lead emails failed", error);
    return { error: error instanceof Error ? error.message : "Muse emails failed" };
  }
}
