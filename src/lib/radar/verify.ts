import { createHash } from "crypto";

/**
 * Checks the server can really do on a lead before it is emailed to Muse.
 *
 * What is real, and what is not (16-17 Dec 2026, after Muse found 0 of 49
 * emailed leads it could reply to):
 * - Facebook: NOT checkable. A logged-out server gets Facebook's log-in page,
 *   never the post, and cannot see what Muse's Facebook Page can see. Group
 *   posts only show to members, and a Page can only post in groups that let
 *   Pages join. So Facebook leads are never emailed to Muse; they stay in the
 *   admin radar queue for a person whose own profile is in the group.
 * - Reddit: checkable only with approved Reddit API keys (REDDIT_CLIENT_ID /
 *   REDDIT_CLIENT_SECRET). Without them Reddit answers 403, so the lead is
 *   not emailed. With them we read the post itself: real date, removed or
 *   deleted, and the real title.
 * - Other public pages (Craigslist-style listings, forums, Gumtree, ...): the
 *   server opens the exact link, needs a working page that still contains the
 *   post's title words, no "deleted/expired/filled" notice, and a date the page
 *   itself states.
 */

const TIMEOUT_MS = 8_000;
const MAX_BYTES = 1_500_000;
const USER_AGENT = "Mozilla/5.0 (compatible; HireADroneJobRadar/1.0; +https://hireadrone.co)";

export type LinkCheck =
  /** The server opened the post and it looked live. */
  | { status: "ok"; postedAt: string | null; dateSource: string; pageText: string; checked: string }
  /** It will never pass (gone, wrong post, can't be reached by Muse): remember and do not try again. */
  | { status: "reject"; reason: string }
  /** Could not tell this time (timeout, server error): try again next run. */
  | { status: "retry"; reason: string }
  /** The server cannot check this site; the lead is still sent, clearly labelled as not checked. */
  | { status: "unverified"; reason: string };

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^(www|m|mobile|old|new)\./, "");
  } catch {
    return "";
  }
}

/** Sites where a logged-out server only ever gets a log-in wall, so nothing about the post can be checked. */
const LOGIN_WALLED: [RegExp, string][] = [
  [/(^|\.)instagram\.com$/, "Instagram: log-in wall, the server cannot check the post."],
  [/(^|\.)linkedin\.com$/, "LinkedIn: log-in wall, the server cannot check the post."],
  [/(^|\.)nextdoor\.(com|co\.uk)$/, "Nextdoor: members only, the server cannot check the post."],
  [/(^|\.)(x|twitter)\.com$/, "X: log-in wall, the server cannot check the post."],
  [/(^|\.)threads\.(net|com)$/, "Threads: log-in wall, the server cannot check the post."],
  [/(^|\.)tiktok\.com$/, "TikTok: the server cannot check the post."],
];

/** Why a link can never be checked by the server, or null when it can be tried. */
export function uncheckableReason(url: string): string | null {
  const host = hostOf(url);
  if (!host) return "No usable link.";
  return LOGIN_WALLED.find(([pattern]) => pattern.test(host))?.[1] ?? null;
}

const STOP = new Set(
  "the and for with you your from that this have need needed looking anyone near area drone pilot pilots job jobs facebook reddit group post posts any who can into about some what when will just".split(" "),
);

/** Distinctive words of a title, to check the page we opened is the post we were told about. */
export function titleWords(title: string): string[] {
  const cleaned = title
    .replace(/\s[-|:]\s.*$/, "") // " - Facebook", " | Salt Lake City", ": r/nagpur - Reddit"
    .replace(/\.\.\.|…/g, " ")
    .toLowerCase();
  const words = cleaned.match(/[\p{L}\p{N}]{4,}/gu) ?? [];
  return Array.from(new Set(words.filter((w) => !STOP.has(w))));
}

/** True when most of the title's distinctive words are on the page. */
export function pageMatchesTitle(pageText: string, title: string | null): boolean {
  if (!title) return false;
  const words = titleWords(title);
  if (words.length === 0) return false;
  const text = pageText.toLowerCase();
  const found = words.filter((w) => text.includes(w)).length;
  return found / words.length >= 0.6;
}

const GONE =
  /\b(this (posting|listing|ad|post|job) (has been|was) (deleted|removed|flagged|expired|closed)|(posting|listing|ad|job) (has )?expired|no longer (available|accepting)|position (has been )?filled|page not found|404 not found|this page (isn't|is not) available|\[deleted\]|\[removed\])\b/i;

/** Visible text of an HTML page, roughly. */
export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function validDate(value: string | undefined | null, now: number): string | null {
  if (!value) return null;
  const d = new Date(value);
  const t = d.getTime();
  // Ignore nonsense and dates in the future (a deadline is not a post date).
  if (Number.isNaN(t) || t > now + 86_400_000 || t < Date.UTC(2015, 0, 1)) return null;
  return d.toISOString();
}

/** The date a page says it was published, from its own metadata. Null when it states none. */
export function pageDate(html: string, now = Date.now()): string | null {
  const patterns = [
    /<meta[^>]+(?:property|name|itemprop)=["'](?:article:published_time|og:published_time|datePublished|date|pubdate|publish-date|dc\.date)["'][^>]*content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name|itemprop)=["'](?:article:published_time|og:published_time|datePublished|date|pubdate)["']/i,
    /"datePosted"\s*:\s*"([^"]+)"/i,
    /"datePublished"\s*:\s*"([^"]+)"/i,
    /"dateCreated"\s*:\s*"([^"]+)"/i,
    /<time[^>]+datetime=["']([^"']+)["']/i,
  ];
  for (const pattern of patterns) {
    const found = validDate(html.match(pattern)?.[1], now);
    if (found) return found;
  }
  return null;
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => undefined);
  return Buffer.concat(chunks).toString("utf8");
}

/** Opens a public page (not a log-in-walled site) and checks it is the live post. */
export async function checkPublicPage(url: string, title: string | null, now = Date.now()): Promise<LinkCheck> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml" },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    return { status: "retry", reason: `could not open the link (${error instanceof Error ? error.message : "error"})` };
  }
  if (response.status === 404 || response.status === 410) return { status: "reject", reason: `the link is gone (${response.status})` };
  if (response.status === 401 || response.status === 403) {
    return { status: "unverified", reason: `the site refused the server (${response.status}), so the post could not be checked` };
  }
  if (response.status >= 500 || response.status === 429) return { status: "retry", reason: `the site answered ${response.status}` };
  if (!response.ok) return { status: "reject", reason: `the site answered ${response.status}` };
  const html = await readCapped(response);
  const text = htmlToText(html);
  const gone = text.match(GONE)?.[0];
  if (gone) return { status: "reject", reason: `the page says "${gone}"` };
  if (!pageMatchesTitle(text, title)) {
    return { status: "unverified", reason: "the page the link opens does not contain the post's title, so it may be a different post or a list page" };
  }
  const postedAt = pageDate(html, now);
  const finalHost = hostOf(response.url || url);
  return {
    status: "ok",
    postedAt,
    dateSource: postedAt ? "the page's own published date" : "",
    pageText: text.slice(0, 6000),
    checked: `The server opened the exact link (${finalHost}) on ${new Date(now).toISOString().slice(0, 16).replace("T", " ")} UTC: page loads, contains the post's title, no "deleted/expired/filled" notice.`,
  };
}

// ---------------------------------------------------------------------------
// Reddit
// ---------------------------------------------------------------------------

/** The post id in a Reddit link (".../comments/<id>/..."). */
export function redditPostId(url: string): string | null {
  return url.match(/reddit\.com\/(?:r\/[^/]+\/)?comments\/([a-z0-9]{5,10})(?:\/|$)/i)?.[1]?.toLowerCase() ?? null;
}

async function redditToken(): Promise<string | null> {
  const id = process.env.REDDIT_CLIENT_ID;
  const secret = process.env.REDDIT_CLIENT_SECRET;
  if (!id || !secret) return null;
  const response = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "web:drone-jobs-job-radar:1.0",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return null;
  return ((await response.json()) as { access_token?: string }).access_token ?? null;
}

/** Reads a Reddit post through the API (needs approved keys). */
export async function checkRedditPost(url: string, title: string | null): Promise<LinkCheck> {
  const id = redditPostId(url);
  if (!id) return { status: "reject", reason: "not a link to a single Reddit post" };
  let token: string | null;
  try {
    token = await redditToken();
  } catch {
    return { status: "retry", reason: "Reddit sign-in failed" };
  }
  if (!token) {
    return {
      status: "unverified",
      reason: "Reddit refuses the server without approved Reddit API keys, so it could not check the post is live, its date or that the link opens the right post",
    };
  }
  let response: Response;
  try {
    response = await fetch(`https://oauth.reddit.com/api/info?id=t3_${id}&raw_json=1`, {
      headers: { Authorization: `Bearer ${token}`, "User-Agent": "web:drone-jobs-job-radar:1.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { status: "retry", reason: "Reddit did not answer" };
  }
  if (!response.ok) return { status: response.status >= 500 ? "retry" : "reject", reason: `Reddit answered ${response.status}` };
  const json = (await response.json()) as {
    data?: { children?: { data: { title?: string; selftext?: string; created_utc?: number; removed_by_category?: string | null; locked?: boolean; author?: string } }[] };
  };
  const post = json.data?.children?.[0]?.data;
  if (!post) return { status: "reject", reason: "Reddit has no post with that id" };
  if (post.removed_by_category || post.author === "[deleted]" || post.selftext === "[removed]" || post.selftext === "[deleted]") {
    return { status: "reject", reason: "the Reddit post was removed or deleted" };
  }
  if (post.locked) return { status: "reject", reason: "the Reddit post is locked, so nobody can reply" };
  const pageText = `${post.title ?? ""}\n${post.selftext ?? ""}`;
  if (title && !pageMatchesTitle(pageText, title)) {
    return { status: "reject", reason: "the Reddit post the link opens has a different title, so it is probably the wrong post" };
  }
  const postedAt = post.created_utc ? new Date(post.created_utc * 1000).toISOString() : null;
  return {
    status: "ok",
    postedAt,
    dateSource: postedAt ? "Reddit's own post time" : "",
    pageText: pageText.slice(0, 6000),
    checked: "The server read the post through the Reddit API: not removed, deleted or locked, title matches.",
  };
}

function metaContent(html: string, name: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!new RegExp(`(?:property|name)\\s*=\\s*["']${name}["']`, "i").test(tag)) continue;
    const value = tag.match(/content\s*=\s*"([^"]*)"/i)?.[1] ?? tag.match(/content\s*=\s*'([^']*)'/i)?.[1];
    if (value) return htmlToText(value.replace(/&#0?39;|&#x27;/gi, "'"));
  }
  return null;
}

/** Facebook only states a post's time inside its page data; null when it is not there. */
export function facebookDate(html: string, now = Date.now()): string | null {
  const unix = html.match(/"(?:creation_time|publish_time|created_time)"\s*:\s*(\d{10})\b/)?.[1];
  return unix ? validDate(new Date(Number(unix) * 1000).toISOString(), now) : null;
}

/**
 * Opens a Facebook post link without logging in. Public posts usually come
 * back with the real post text in the page preview tags (checked 24 Dec: 13
 * of 14 lead links opened the post in a logged-out browser). Never a reason
 * to drop a lead: anything the server can't see is sent, labelled.
 */
export async function checkFacebookPost(url: string, title: string | null, now = Date.now()): Promise<LinkCheck> {
  if (/facebook\.com\/fb-answers\//i.test(url)) {
    return {
      status: "unverified",
      reason: "this link is a Facebook \"answers\" page (a Meta AI summary of several posts), not one post: find the original post on that page",
    };
  }
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html", "Accept-Language": "en" },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    return { status: "unverified", reason: `Facebook did not answer the server (${error instanceof Error ? error.message : "error"})` };
  }
  if (!response.ok) return { status: "unverified", reason: `Facebook answered ${response.status} to the server` };
  const html = await readCapped(response);
  if (/This content isn(?:'|&#039;|’)t available/i.test(html)) {
    return {
      status: "unverified",
      reason: "Facebook shows \"This content isn't available\" to a logged-out visitor: the post is in a private group (members only) or was deleted",
    };
  }
  const description = metaContent(html, "og:description") ?? metaContent(html, "description");
  const ogTitle = metaContent(html, "og:title") ?? "";
  if (!description || /log in or sign up|see posts, photos and more on facebook/i.test(description)) {
    return { status: "unverified", reason: "Facebook gave the server its log-in page, not the post" };
  }
  const pageText = `${ogTitle}\n${description}`;
  const matches = !title || pageMatchesTitle(pageText, title);
  const postedAt = facebookDate(html, now);
  return {
    status: "ok",
    postedAt,
    dateSource: postedAt ? "Facebook's own post time" : "",
    pageText,
    checked: `The server opened the exact Facebook link (not logged in): the post is public and its text is below.${
      matches ? "" : " WARNING: the post's text does not match the title the search gave, so check it is the job described."
    }`,
  };
}

/** Runs the right check for the link. */
export async function checkLink(url: string, title: string | null, now = Date.now()): Promise<LinkCheck> {
  if (/(^|\.)(facebook|fb)\.com$/.test(hostOf(url))) return checkFacebookPost(url, title, now);
  const blocked = uncheckableReason(url);
  if (blocked) return { status: "unverified", reason: blocked };
  if (/(^|\.)reddit\.com$/.test(hostOf(url)) || hostOf(url) === "redd.it") return checkRedditPost(url, title);
  return checkPublicPage(url, title, now);
}

// ---------------------------------------------------------------------------
// Same text, different link
// ---------------------------------------------------------------------------

/**
 * A key for the words of a post, so the same request cross-posted under
 * different links (e.g. one "Drone pilot required" text in r/nagpur, r/Indore
 * and r/Jabalpur) is emailed once. Null when there is too little text.
 */
export function textFingerprint(text: string): string | null {
  const words = text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .match(/[\p{L}\p{N}]+/gu);
  if (!words || words.length < 8) return null;
  return `text:${createHash("sha1").update(words.slice(0, 16).join(" ")).digest("hex").slice(0, 20)}`;
}
