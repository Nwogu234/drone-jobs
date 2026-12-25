import { createHash } from "crypto";
import {
  DRONE_WORDS,
  RADAR_MAX_AGE_DAYS,
  RADAR_MAX_CLASSIFY_PER_SCAN,
  RADAR_MIN_CONFIDENCE,
  RADAR_TENDER_MAX_AGE_DAYS,
  REQUEST_WORDS,
  SKIP_WORDS,
} from "@/config/radar";
import { RADAR_PILOT_POSTS_FIRST } from "@/config/radar-web";
import { assessPost, fillQuoteLink, quoteUrlFor } from "@/lib/radar/classify";
import { fetchBluesky, fetchFeeds, fetchReddit } from "@/lib/radar/sources";
import { checkLink } from "@/lib/radar/verify";
import { fetchWebSearch } from "@/lib/radar/web-search";
import type { Assessment, RawPost } from "@/lib/radar/types";
import { getServiceClient } from "@/lib/supabase";

export interface ScanResult {
  skipped?: "too-soon";
  lastScanAt?: string;
  found: number;
  checked: number;
  added: number;
  notes: string[];
}

/** A link without "www.", tracking bits or a trailing slash, to spot the same post twice. */
export function normaliseUrl(url: string): string {
  try {
    const u = new URL(url);
    for (const k of Array.from(u.searchParams.keys())) if (/^(utm_|fbclid|ref|mibextid|rdt)/i.test(k)) u.searchParams.delete(k);
    return `${u.hostname.replace(/^(www|m|mobile)\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

/** The title alone asks for drone work, e.g. "Drone pilot needed in Cape Town". */
function titleAsks(post: RawPost): boolean {
  const title = post.title ?? "";
  return DRONE_WORDS.test(title) && REQUEST_WORDS.test(title) && !SKIP_WORDS.test(title);
}

/** Cheap first pass so the reply writer only sees likely requests. */
export function looksLikeRequest(post: RawPost): boolean {
  const text = `${post.title ?? ""} ${post.body}`;
  const maxAgeDays = post.tender ? RADAR_TENDER_MAX_AGE_DAYS : RADAR_MAX_AGE_DAYS;
  if (post.postedAt && Date.now() - new Date(post.postedAt).getTime() > maxAgeDays * 86_400_000) return false;
  // A tender asks in its own words ("appointment of a service provider"), so only the drone words count.
  if (post.tender) return DRONE_WORDS.test(text);
  // A web search can pair one post's title with another post's text, so that text cannot rule out a clear title.
  if (post.source === "web" && titleAsks(post)) return true;
  return DRONE_WORDS.test(text) && REQUEST_WORDS.test(text) && !SKIP_WORDS.test(text);
}

/**
 * Opens a web find whose title clearly asks for drone work, so it is judged on
 * the post itself. On 24 Dec 2026 a real filming job in Cape Town was skipped
 * because the search showed another post's text under its title.
 */
async function openPost(post: RawPost): Promise<RawPost> {
  if (post.source !== "web" || post.tender || !post.url || !titleAsks(post)) return post;
  const link = await checkLink(post.url, post.title).catch(() => null);
  if (link?.status !== "ok" || !link.pageText.trim()) return post;
  return { ...post, openedText: link.pageText, postedAt: link.postedAt ?? post.postedAt };
}

async function assessOpened(found: RawPost): Promise<ReturnType<typeof leadRow>> {
  const post = await openPost(found);
  if (post.openedText && post.postedAt && Date.now() - new Date(post.postedAt).getTime() > RADAR_MAX_AGE_DAYS * 86_400_000) {
    return leadRow(post, {
      isRequest: false,
      confidence: 0,
      serviceSlug: null,
      city: null,
      countryCode: null,
      reason: `Opened the post: it is from ${post.postedAt.slice(0, 10)}, too old.`,
      reply: "",
    });
  }
  return leadRow(post, await assessPost(post));
}

function leadRow(post: RawPost, assessment: Assessment) {
  const quoteUrl = quoteUrlFor(assessment, post.source);
  const keep = assessment.isRequest && assessment.confidence >= RADAR_MIN_CONFIDENCE;
  return {
    source: post.source,
    external_id: post.externalId,
    url: post.url,
    author: post.author,
    title: post.title?.slice(0, 500) ?? null,
    // Muse's email quotes this as the search text, so say when it is the post itself.
    body: (post.openedText ? `[Text of the post, opened by our server] ${post.openedText}` : post.body).slice(0, 8000),
    posted_at: post.postedAt,
    confidence: assessment.confidence,
    service_slug: assessment.serviceSlug,
    location: [assessment.city, assessment.countryCode?.toUpperCase()].filter(Boolean).join(", ") || null,
    country_code: assessment.countryCode,
    reason: assessment.reason.slice(0, 500),
    // Nobody comments on a tender: its draft is a note for the team, without our link.
    draft_reply: post.tender ? assessment.reply : fillQuoteLink(assessment.reply, quoteUrl),
    quote_url: quoteUrl,
    // Posts that are not jobs are kept as "skipped by radar" so they are never paid for twice.
    status: keep ? "new" : "skipped",
    handled_by: keep ? null : "radar",
    handled_at: keep ? null : new Date().toISOString(),
  };
}

async function runLimited<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      results.push(await task(current));
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Look for new job requests on every source, score them, draft replies and
 * add the real ones to the queue. Skips if another scan ran in the last
 * `minGapMinutes`.
 */
export async function runScan(trigger: string, minGapMinutes: number): Promise<ScanResult> {
  const supabase = getServiceClient();

  const { data: last } = await supabase
    .from("radar_scans")
    .select("started_at")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last && Date.now() - new Date(last.started_at).getTime() < minGapMinutes * 60_000) {
    return { skipped: "too-soon", lastScanAt: last.started_at, found: 0, checked: 0, added: 0, notes: [] };
  }
  const { data: scan } = await supabase.from("radar_scans").insert({ trigger }).select("id").single();

  const results = await Promise.all([
    fetchReddit(),
    fetchBluesky(),
    fetchFeeds(),
    fetchWebSearch().catch((error) => ({
      posts: [] as RawPost[],
      notes: [`Web search failed: ${error instanceof Error ? error.message : "error"}.`],
    })),
  ]);
  const notes = results.flatMap((r) => r.notes);
  // The same post can come from Google Alerts and web search: keep it once.
  const byUrl = new Map<string, RawPost>();
  for (const post of results.flatMap((r) => r.posts).filter(looksLikeRequest)) {
    const key = post.url ? normaliseUrl(post.url) : `${post.source}:${post.externalId}`;
    if (!byUrl.has(key) || post.nearPilot) byUrl.set(key, post);
  }
  const candidates = Array.from(byUrl.values());

  // Leave out posts we have already looked at.
  const seen = new Set<string>();
  for (const source of ["reddit", "bluesky", "web"] as const) {
    const ids = candidates.filter((p) => p.source === source).map((p) => p.externalId);
    for (let i = 0; i < ids.length; i += 100) {
      const { data } = await supabase
        .from("radar_leads")
        .select("external_id")
        .eq("source", source)
        .in("external_id", ids.slice(i, i + 100));
      for (const row of data ?? []) seen.add(`${source}:${row.external_id}`);
    }
  }
  // ...and posts already in the queue under another source or id (same link).
  const urls = candidates.map((p) => p.url).filter((u): u is string => Boolean(u));
  const seenUrls = new Set<string>();
  for (let i = 0; i < urls.length; i += 100) {
    const { data } = await supabase.from("radar_leads").select("url").in("url", urls.slice(i, i + 100));
    for (const row of data ?? []) if (row.url) seenUrls.add(normaliseUrl(row.url));
  }
  const unseen = candidates
    .filter((p) => !seen.has(`${p.source}:${p.externalId}`))
    .filter((p) => !p.url || !seenUrls.has(normaliseUrl(p.url)))
    .sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));
  // Finds near our own pilots are read first. Most have no date, so the newest-first order would drop them.
  const first = unseen.filter((p) => p.nearPilot).slice(0, RADAR_PILOT_POSTS_FIRST);
  const fresh = [...first, ...unseen.filter((p) => !first.includes(p))].slice(0, RADAR_MAX_CLASSIFY_PER_SCAN);

  const rows = await runLimited(fresh, 6, assessOpened);
  let added = 0;
  if (rows.length > 0) {
    const { error } = await supabase
      .from("radar_leads")
      .upsert(rows, { onConflict: "source,external_id", ignoreDuplicates: true });
    if (error) notes.push(`Saving leads failed: ${error.message}`);
    else added = rows.filter((r) => r.status === "new").length;
  }

  const result = { found: candidates.length, checked: fresh.length, added, notes };
  if (scan?.id) {
    await supabase
      .from("radar_scans")
      .update({ found: candidates.length, added, notes: notes.join("\n").slice(0, 4000) || null })
      .eq("id", scan.id);
  }
  return result;
}

/** A post someone on the team pasted in by hand (Facebook groups, Nextdoor, WhatsApp...). */
export async function addManualLead(input: { text: string; url: string | null; where: string | null }) {
  const post: RawPost = {
    source: "manual",
    externalId: createHash("sha256").update(input.url || input.text).digest("hex").slice(0, 32),
    url: input.url,
    author: input.where,
    title: null,
    body: input.text,
    postedAt: null,
  };
  // Already in the queue? Return it as it is: keeps who it is assigned to and
  // whether it was posted, and spends no AI call on a duplicate (F35, F36).
  const supabase = getServiceClient();
  const { data: existing } = await supabase
    .from("radar_leads")
    .select("id")
    .eq("source", post.source)
    .eq("external_id", post.externalId)
    .maybeSingle();
  if (existing) return existing.id as string;
  const assessment = await assessPost(post, true);
  const row = {
    ...leadRow(post, { ...assessment, isRequest: true, confidence: Math.max(assessment.confidence, RADAR_MIN_CONFIDENCE) }),
    status: "new",
    handled_by: null,
    handled_at: null,
  };
  const { data, error } = await supabase.from("radar_leads").insert(row).select("id").single();
  if (error?.code === "23505") {
    const { data: raced } = await supabase
      .from("radar_leads")
      .select("id")
      .eq("source", post.source)
      .eq("external_id", post.externalId)
      .single();
    return raced?.id as string;
  }
  if (error) throw new Error(error.message);
  return data.id as string;
}
