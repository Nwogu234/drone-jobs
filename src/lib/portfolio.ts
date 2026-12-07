import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_PHOTOS, MAX_VIDEOS, storeLimitBytes } from "@/config/portfolio";
import { getPublicClient } from "@/lib/supabase";

/** One photo or video in a pilot's portfolio, as clients see it. */
export interface PortfolioItem {
  id: string;
  created_at: string;
  pilot_id: string;
  kind: "photo" | "video";
  url: string;
  thumb_url: string;
  width: number | null;
  height: number | null;
  duration_s: number | null;
  caption: string | null;
  service_slug: string | null;
}

/** The private row, with what only the server and admin see. */
export interface PilotMediaRow extends PortfolioItem {
  bytes: number;
  hidden_at: string | null;
}

export const PORTFOLIO_COLUMNS =
  "id, created_at, pilot_id, kind, url, thumb_url, width, height, duration_s, caption, service_slug";

/** Every file is stored under portfolio/<pilot id>/ in the blob store. */
export function portfolioPrefix(pilotId: string): string {
  return `portfolio/${pilotId}/`;
}

/**
 * True when the address is a file in our public blob store under this pilot's
 * folder. Stops a pilot from saving someone else's file, or any other web
 * address, as their portfolio.
 */
export function isOwnBlobUrl(value: unknown, pilotId: string): value is string {
  if (typeof value !== "string" || value.length > 500) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    /^[a-z0-9]+\.public\.blob\.vercel-storage\.com$/i.test(url.hostname) &&
    url.pathname.startsWith(`/${portfolioPrefix(pilotId)}`) &&
    !url.search &&
    !url.hash
  );
}

export function isPortfolioConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

/** A pilot's own items, hidden ones included, newest first. */
export async function listPilotMedia(supabase: SupabaseClient, pilotId: string): Promise<PilotMediaRow[] | null> {
  const { data, error } = await supabase
    .from("pilot_media")
    .select("*")
    .eq("pilot_id", pilotId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) {
    // Before the SQL is run the table does not exist: the desk shows a notice instead.
    console.error("[portfolio] could not list media", error.message);
    return null;
  }
  return (data ?? []) as PilotMediaRow[];
}

export function slotsLeft(items: Pick<PilotMediaRow, "kind">[]): { photo: number; video: number } {
  const photos = items.filter((i) => i.kind === "photo").length;
  const videos = items.filter((i) => i.kind === "video").length;
  return { photo: Math.max(0, MAX_PHOTOS - photos), video: Math.max(0, MAX_VIDEOS - videos) };
}

/** Bytes stored across every pilot, to stay inside the free blob allowance. */
export async function storedBytes(supabase: SupabaseClient): Promise<number> {
  let total = 0;
  for (let page = 0; page < 20; page++) {
    const { data, error } = await supabase
      .from("pilot_media")
      .select("bytes")
      .order("id")
      .range(page * 1000, page * 1000 + 999);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) total += Number(row.bytes) || 0;
    if (!data || data.length < 1000) break;
  }
  return total;
}

export async function storeIsFull(supabase: SupabaseClient): Promise<boolean> {
  return (await storedBytes(supabase)) >= storeLimitBytes();
}

/** Public portfolio of one pilot (verified pilots only, nothing the admin hid). */
export async function loadPortfolio(pilotId: string): Promise<PortfolioItem[]> {
  const supabase = getPublicClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("pilot_portfolio")
    .select(PORTFOLIO_COLUMNS)
    .eq("pilot_id", pilotId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) {
    console.error("[portfolio] could not load portfolio", error.message);
    return [];
  }
  return sortForShow((data ?? []) as PortfolioItem[]);
}

/** Portfolios of many pilots at once, for the roster and the quotes dashboard. */
export async function loadPortfolios(
  supabase: SupabaseClient | null,
  pilotIds: string[],
): Promise<Map<string, PortfolioItem[]>> {
  const result = new Map<string, PortfolioItem[]>();
  const client = supabase ?? getPublicClient();
  const ids = Array.from(new Set(pilotIds)).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!client || ids.length === 0) return result;
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await client
      .from("pilot_portfolio")
      .select(PORTFOLIO_COLUMNS)
      .in("pilot_id", ids.slice(i, i + 200))
      .order("created_at", { ascending: false })
      .limit(2000);
    if (error) {
      console.error("[portfolio] could not load portfolios", error.message);
      return result;
    }
    for (const item of (data ?? []) as PortfolioItem[]) {
      const list = result.get(item.pilot_id) ?? [];
      list.push(item);
      result.set(item.pilot_id, list);
    }
  }
  result.forEach((list, id) => result.set(id, sortForShow(list)));
  return result;
}

/** Video first (it is the showreel), then photos newest first. */
function sortForShow(items: PortfolioItem[]): PortfolioItem[] {
  return [...items].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "video" ? -1 : 1;
    return b.created_at.localeCompare(a.created_at);
  });
}
