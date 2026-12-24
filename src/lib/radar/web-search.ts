import {
  RADAR_PILOT_SEARCHES_PER_SCAN,
  RADAR_WEB_FRESHNESS,
  RADAR_WEB_QUERIES,
  RADAR_WEB_SEARCHES_PER_DAY,
  RADAR_WEB_SEARCHES_PER_SCAN,
  type WebSearchQuery,
} from "@/config/radar-web";
import { loadPilotSearches, pickPilotSearches } from "@/lib/radar/pilot-areas";
import { cleanText, type SourceResult } from "@/lib/radar/sources";
import type { RawPost } from "@/lib/radar/types";
import { getServiceClient } from "@/lib/supabase";

/**
 * Job Radar source: the Brave Search API (needs BRAVE_SEARCH_API_KEY, already
 * used by job rescue). It only reads search results, the same thing anyone
 * sees on a search page. It never opens Facebook, LinkedIn or any other site
 * while signed in, and never posts or sends messages.
 */

const STATE_KEY = "radar_web_search";
const TIMEOUT_MS = 10_000;

interface WebState {
  /** UTC day the count is for, YYYY-MM-DD. */
  day: string;
  /** Searches made that day. */
  used: number;
  /** Where the next scan starts in RADAR_WEB_QUERIES. */
  next: number;
  /** Searches around signed-up pilots, and the day each last ran. */
  ran?: Record<string, string>;
}

interface BraveResult {
  title?: string;
  url?: string;
  description?: string;
  page_age?: string;
  age?: string;
  extra_snippets?: string[];
}

/** "3 days ago", "1 week ago", "5 hours ago" -> a date. Brave sometimes gives only this. */
export function parseAge(age: string | undefined, now = Date.now()): string | null {
  if (!age) return null;
  const rel = age.match(/(\d+)\s*(minute|hour|day|week|month)s?\s+ago/i);
  if (rel) {
    const unit = { minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000, month: 2_592_000_000 }[
      rel[2].toLowerCase() as "minute"
    ];
    return new Date(now - Number(rel[1]) * unit).toISOString();
  }
  const date = new Date(age);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** One Brave result as a radar post. */
export function braveToPost(item: BraveResult, now = Date.now()): RawPost | null {
  if (!item.url) return null;
  let host: string;
  try {
    host = new URL(item.url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
  const body = cleanText([item.description ?? "", ...(item.extra_snippets ?? [])].join(" "));
  const title = cleanText(item.title ?? "");
  if (!body && !title) return null;
  return {
    source: "web",
    externalId: item.url.slice(0, 500),
    url: item.url,
    author: host,
    title: title || null,
    body,
    postedAt: parseAge(item.page_age, now) ?? parseAge(item.age, now),
  };
}

/** The searches for this scan (around our pilots first, then the general ones), and the state to save after it. */
export function pickQueries(
  state: WebState | null,
  today: string,
  all: WebSearchQuery[] = RADAR_WEB_QUERIES,
  perScan = RADAR_WEB_SEARCHES_PER_SCAN,
  perDay = RADAR_WEB_SEARCHES_PER_DAY,
  aroundPilots: WebSearchQuery[] = [],
): { queries: WebSearchQuery[]; pilotQueries: WebSearchQuery[]; state: WebState } {
  const used = state?.day === today ? state.used : 0;
  const start = (state?.next ?? 0) % Math.max(all.length, 1);
  const room = Math.max(0, Math.min(perScan, perDay - used));
  const pilotQueries = pickPilotSearches(aroundPilots, state?.ran ?? {}, today, Math.min(room, RADAR_PILOT_SEARCHES_PER_SCAN));
  // Forgets searches no longer wanted, so the list cannot grow for ever.
  const ran = Object.fromEntries(aroundPilots.flatMap(({ q }) => (state?.ran?.[q] ? [[q, state.ran[q]]] : [])));
  for (const { q } of pilotQueries) ran[q] = today;
  const count = Math.min(room - pilotQueries.length, all.length);
  const queries = Array.from({ length: count }, (_, i) => all[(start + i) % all.length]);
  return {
    queries,
    pilotQueries,
    state: { day: today, used: used + pilotQueries.length + count, next: (start + count) % Math.max(all.length, 1), ran },
  };
}

async function braveSearch(key: string, query: WebSearchQuery): Promise<BraveResult[]> {
  const params = new URLSearchParams({
    q: query.q,
    count: "20",
    extra_snippets: "true",
    safesearch: "moderate",
  });
  if (RADAR_WEB_FRESHNESS) params.set("freshness", RADAR_WEB_FRESHNESS);
  if (query.country) params.set("country", query.country);
  const response = await fetch(`https://api.search.brave.com/res/v1/web/search?${params}`, {
    headers: { "X-Subscription-Token": key, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`answered ${response.status}`);
  const json = (await response.json()) as { web?: { results?: BraveResult[] } };
  return json.web?.results ?? [];
}

export async function fetchWebSearch(now = Date.now()): Promise<SourceResult> {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) return { posts: [], notes: ["Web search skipped: BRAVE_SEARCH_API_KEY is not set."] };

  const supabase = getServiceClient();
  const today = new Date(now).toISOString().slice(0, 10);
  const { data } = await supabase.from("outreach_state").select("value").eq("key", STATE_KEY).maybeSingle();
  let saved: WebState | null = null;
  try {
    saved = data?.value ? (JSON.parse(data.value as string) as WebState) : null;
  } catch {
    saved = null;
  }
  const notes: string[] = [];
  const aroundPilots = await loadPilotSearches(supabase).catch((error) => {
    notes.push(`Searches around pilots skipped: ${error instanceof Error ? error.message : "error"}.`);
    return [] as WebSearchQuery[];
  });
  const { queries: general, pilotQueries, state } = pickQueries(saved, today, undefined, undefined, undefined, aroundPilots);
  const queries = [...pilotQueries, ...general];
  if (queries.length === 0) return { posts: [], notes };
  // Save first, so two scans at once cannot both spend the same day's searches.
  await supabase.from("outreach_state").upsert({ key: STATE_KEY, value: JSON.stringify(state) }, { onConflict: "key" });

  const posts = new Map<string, RawPost>();
  let failed = 0;
  let empty = 0;
  await Promise.all(
    queries.map(async (query) => {
      try {
        const items = await braveSearch(key, query);
        if (items.length === 0) empty++;
        for (const item of items) {
          const post = braveToPost(item, now);
          if (!post) continue;
          if (pilotQueries.includes(query)) posts.set(post.externalId, { ...post, nearPilot: true, tender: query.tender });
          else if (!posts.has(post.externalId)) posts.set(post.externalId, post);
        }
      } catch (error) {
        failed++;
        notes.push(`Web search ${query.q} failed: ${error instanceof Error ? error.message : "error"}.`);
      }
    }),
  );
  notes.push(`Web search: ${queries.length - failed} of ${queries.length} searches ran, ${posts.size} results${empty ? ` (${empty} searches found nothing)` : ""}.`);
  if (pilotQueries.length) notes.push(`Around our pilots: ${pilotQueries.map(({ q }) => q).join("; ")}.`);
  return { posts: Array.from(posts.values()), notes };
}
