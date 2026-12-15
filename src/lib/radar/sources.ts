import { searchesForScan } from "@/config/radar";
import type { RawPost } from "@/lib/radar/types";

/**
 * Readers for public posts. Each one only reads public search results through
 * the platform's own public endpoints or feeds. Nothing here logs in as a
 * person, posts, comments or sends messages.
 */

const USER_AGENT = "web:drone-jobs-job-radar:1.0 (public search reader)";
const TIMEOUT_MS = 10_000;

async function getJson(url: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.json();
}

export interface SourceResult {
  posts: RawPost[];
  notes: string[];
}

// ---------------------------------------------------------------------------
// Reddit
// ---------------------------------------------------------------------------

interface RedditListing {
  data?: {
    children?: {
      data: {
        id: string;
        permalink: string;
        title?: string;
        selftext?: string;
        author?: string;
        created_utc?: number;
        subreddit?: string;
        over_18?: boolean;
      };
    }[];
  };
}

async function redditToken(): Promise<string | null> {
  const id = process.env.REDDIT_CLIENT_ID;
  const secret = process.env.REDDIT_CLIENT_SECRET;
  if (!id || !secret) return null;
  const data = (await getJson("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  })) as { access_token?: string };
  return data.access_token ?? null;
}

export async function fetchReddit(searches = searchesForScan()): Promise<SourceResult> {
  const notes: string[] = [];
  const posts = new Map<string, RawPost>();
  // Reddit closed its public search to readers without an approved API key on
  // 30 May 2026 (every call answered 403), and commercial use needs a deal
  // with Reddit. Without keys, skip it instead of failing every scan.
  if (!process.env.REDDIT_CLIENT_ID || !process.env.REDDIT_CLIENT_SECRET) {
    return { posts: [], notes: ["Reddit skipped: it needs approved API access (REDDIT_CLIENT_ID / REDDIT_CLIENT_SECRET)."] };
  }
  let token: string | null = null;
  try {
    token = await redditToken();
  } catch (error) {
    notes.push(`Reddit sign-in failed (${error instanceof Error ? error.message : "error"}), using public search.`);
  }
  const base = token ? "https://oauth.reddit.com/search" : "https://www.reddit.com/search.json";
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

  for (const query of searches) {
    try {
      const params = new URLSearchParams({ q: query, sort: "new", t: "week", limit: "25", raw_json: "1" });
      const listing = (await getJson(`${base}?${params}`, { headers })) as RedditListing;
      for (const child of listing.data?.children ?? []) {
        const post = child.data;
        if (!post?.id || post.over_18) continue;
        posts.set(post.id, {
          source: "reddit",
          externalId: post.id,
          url: `https://www.reddit.com${post.permalink}`,
          author: post.author ? `u/${post.author}${post.subreddit ? ` in r/${post.subreddit}` : ""}` : null,
          title: post.title ?? null,
          body: post.selftext ?? "",
          postedAt: post.created_utc ? new Date(post.created_utc * 1000).toISOString() : null,
        });
      }
    } catch (error) {
      notes.push(`Reddit search "${query}" failed: ${error instanceof Error ? error.message : "error"}.`);
      // Reddit usually blocks every search at once when it blocks, so stop early.
      if (posts.size === 0) break;
    }
  }
  return { posts: Array.from(posts.values()), notes };
}

// ---------------------------------------------------------------------------
// Bluesky
// ---------------------------------------------------------------------------

interface BlueskySearch {
  posts?: {
    uri: string;
    author?: { handle?: string };
    record?: { text?: string; createdAt?: string };
    indexedAt?: string;
  }[];
}

async function blueskySession(): Promise<string | null> {
  const identifier = process.env.BLUESKY_HANDLE;
  const password = process.env.BLUESKY_APP_PASSWORD;
  if (!identifier || !password) return null;
  const data = (await getJson("https://bsky.social/xrpc/com.atproto.server.createSession", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  })) as { accessJwt?: string };
  return data.accessJwt ?? null;
}

export async function fetchBluesky(searches = searchesForScan()): Promise<SourceResult> {
  const notes: string[] = [];
  const posts = new Map<string, RawPost>();
  let token: string | null = null;
  try {
    token = await blueskySession();
  } catch (error) {
    notes.push(`Bluesky sign-in failed: ${error instanceof Error ? error.message : "error"}.`);
  }
  const base = token
    ? "https://bsky.social/xrpc/app.bsky.feed.searchPosts"
    : "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts";
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

  for (const query of searches) {
    try {
      const params = new URLSearchParams({ q: query, sort: "latest", limit: "25" });
      const result = (await getJson(`${base}?${params}`, { headers })) as BlueskySearch;
      for (const post of result.posts ?? []) {
        const handle = post.author?.handle;
        const rkey = post.uri.split("/").pop();
        if (!handle || !rkey || !post.record?.text) continue;
        posts.set(post.uri, {
          source: "bluesky",
          externalId: post.uri,
          url: `https://bsky.app/profile/${handle}/post/${rkey}`,
          author: `@${handle}`,
          title: null,
          body: post.record.text,
          postedAt: post.record.createdAt ?? post.indexedAt ?? null,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "error";
      if (!token && /\b403\b/.test(message)) {
        // Bluesky's public search answers 403 to readers who are not signed in.
        notes.push("Bluesky skipped: its search needs a sign-in. Add BLUESKY_HANDLE and BLUESKY_APP_PASSWORD (a free app password).");
        break;
      }
      notes.push(`Bluesky search "${query}" failed: ${message}.`);
      if (posts.size === 0) break;
    }
  }
  return { posts: Array.from(posts.values()), notes };
}

// ---------------------------------------------------------------------------
// RSS / Atom feeds (Google Alerts and any other public feed)
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

export function cleanText(value: string): string {
  // Feeds often escape HTML twice (an escaped HTML snippet inside XML), so decode twice.
  const once = decodeEntities(value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " "));
  return decodeEntities(once.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string | null {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return match ? match[1] : null;
}

/** Google Alerts wraps links as google.com/url?...&url=<real link>. */
function unwrapLink(link: string): string {
  try {
    const url = new URL(link);
    if (url.hostname.endsWith("google.com") && url.pathname === "/url") {
      return url.searchParams.get("url") ?? url.searchParams.get("q") ?? link;
    }
  } catch {
    /* keep as is */
  }
  return link;
}

export function parseFeed(xml: string): RawPost[] {
  const posts: RawPost[] = [];
  const blocks = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  for (const block of blocks) {
    const atomLink = block.match(/<link[^>]*href="([^"]+)"/i)?.[1];
    const link = unwrapLink(cleanText(atomLink ?? tag(block, "link") ?? ""));
    const title = cleanText(tag(block, "title") ?? "");
    const body = cleanText(tag(block, "content") ?? tag(block, "summary") ?? tag(block, "description") ?? "");
    const id = cleanText(tag(block, "id") ?? tag(block, "guid") ?? link);
    const date = cleanText(tag(block, "published") ?? tag(block, "updated") ?? tag(block, "pubDate") ?? "");
    if (!id || (!title && !body)) continue;
    const parsed = date ? new Date(date) : null;
    posts.push({
      source: "web",
      externalId: id.slice(0, 500),
      url: link || null,
      author: link ? new URL(link, "https://example.com").hostname.replace(/^www\./, "") : null,
      title: title || null,
      body,
      postedAt: parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : null,
    });
  }
  return posts;
}

export function feedUrls(): string[] {
  return (process.env.RADAR_FEED_URLS ?? "")
    .split(/[\s,]+/)
    .map((u) => u.trim())
    .filter((u) => /^https:\/\//.test(u));
}

export async function fetchFeeds(urls = feedUrls()): Promise<SourceResult> {
  const notes: string[] = [];
  const posts: RawPost[] = [];
  for (const url of urls) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/atom+xml, application/rss+xml, text/xml" },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`answered ${response.status}`);
      posts.push(...parseFeed(await response.text()));
    } catch (error) {
      notes.push(`Feed ${new URL(url).host} failed: ${error instanceof Error ? error.message : "error"}.`);
    }
  }
  return { posts, notes };
}
