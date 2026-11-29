import { getServiceClient } from "@/lib/supabase";

export interface PublishedCase {
  reference: string;
  category: string;
  claimant_role: "client" | "pilot";
  verdict_outcome: string;
  public_summary: string;
  published_at: string;
  decided_without_reply: boolean;
  /** Only whether an appeal upheld or changed the decision; the admin's note stays private. */
  appeal_outcome: "upheld" | "changed" | null;
  service_slug: string;
  country_code: string;
  fair: number;
  unfair: number;
}

const COLUMNS =
  "id, reference, category, claimant_role, verdict_outcome, public_summary, published_at, decided_without_reply, appeal_result, brief_id";

async function enrich(rows: Record<string, unknown>[]): Promise<(PublishedCase & { id: string })[]> {
  if (!rows.length) return [];
  const supabase = getServiceClient();
  const ids = rows.map((r) => r.id as string);
  const [briefs, votes] = await Promise.all([
    supabase.from("job_briefs").select("id, service_slug, country_code").in("id", rows.map((r) => r.brief_id as string)),
    supabase.from("dispute_votes").select("dispute_id, fair").in("dispute_id", ids),
  ]);
  const briefMap = new Map((briefs.data ?? []).map((b) => [b.id as string, b]));
  return rows.map((r) => {
    const b = briefMap.get(r.brief_id as string);
    const v = (votes.data ?? []).filter((x) => x.dispute_id === r.id);
    return {
      id: r.id as string,
      reference: r.reference as string,
      category: r.category as string,
      claimant_role: r.claimant_role as "client" | "pilot",
      verdict_outcome: r.verdict_outcome as string,
      public_summary: r.public_summary as string,
      published_at: r.published_at as string,
      decided_without_reply: Boolean(r.decided_without_reply),
      appeal_outcome: r.appeal_result
        ? (String(r.appeal_result).startsWith("Decision upheld") ? "upheld" : "changed")
        : null,
      service_slug: (b?.service_slug as string) ?? "",
      country_code: (b?.country_code as string) ?? "",
      fair: v.filter((x) => x.fair).length,
      unfair: v.filter((x) => !x.fair).length,
    };
  });
}

export async function listPublishedCases(limit = 60) {
  try {
    const { data } = await getServiceClient()
      .from("disputes")
      .select(COLUMNS)
      .not("published_at", "is", null)
      .eq("status", "decided")
      .order("published_at", { ascending: false })
      .limit(limit);
    return enrich((data ?? []) as Record<string, unknown>[]);
  } catch {
    return [];
  }
}

export async function getPublishedCase(reference: string) {
  try {
    const supabase = getServiceClient();
    const { data } = await supabase
      .from("disputes")
      .select(COLUMNS)
      .eq("reference", reference.toUpperCase())
      .not("published_at", "is", null)
      .eq("status", "decided")
      .maybeSingle();
    if (!data) return null;
    const [item] = await enrich([data as Record<string, unknown>]);
    const { data: opinions } = await supabase
      .from("dispute_opinions")
      .select("id, body, created_at")
      .eq("dispute_id", item.id)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(50);
    return { ...item, opinions: (opinions ?? []) as { id: string; body: string; created_at: string }[] };
  } catch {
    return null;
  }
}
