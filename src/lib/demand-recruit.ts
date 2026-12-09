import type { SupabaseClient } from "@supabase/supabase-js";
import {
  RECRUIT_COOLDOWN_DAYS,
  RECRUIT_ENOUGH_DRAFTS,
  RECRUIT_HOTSPOTS_PER_RUN,
  RECRUIT_SITES_PER_HOTSPOT,
} from "@/config/demand";
import { getMarket } from "@/config/markets";
import type { RunLog } from "@/lib/agents/store";
import { countryName } from "@/lib/brief-text";
import { buildDemandMap, type DemandMap, type Hotspot } from "@/lib/demand";
import { webSearch } from "@/lib/job-rescue";
import { domainOf, rowToProspect } from "@/lib/outreach";
import { loadSuppressions } from "@/lib/outreach-db";
import {
  companiesHouseNear,
  croNear,
  readSiteByUrl,
  readWebsite,
  type Candidate,
  type SiteRead,
} from "@/lib/prospect-finder";

/**
 * Demand-led recruiting, run by the Worker AI each morning before the
 * outreach autopilot:
 *
 *   1. Builds the demand map (job briefs + Job Radar finds vs pilots).
 *   2. For the top hotspots in countries we may email, with no pilot in range
 *      and few drafts nearby, searches the public registers and the web for
 *      drone businesses there and saves them as private draft profiles.
 *   3. The outreach autopilot then emails drafts near hotspots first.
 *
 * It never sends anything itself, and every draft still has to pass the
 * same legal check per country before the autopilot emails it.
 * Hotspots in countries we may not cold email are only reported.
 */

const SWEEPS_KEY = "demand_sweeps";

export interface RecruitReport {
  map: DemandMap;
  searched: { hotspot: string; found: number; added: number; notes: string[] }[];
}

async function loadSweeps(supabase: SupabaseClient): Promise<Record<string, string>> {
  const { data } = await supabase.from("outreach_state").select("value").eq("key", SWEEPS_KEY).maybeSingle();
  try {
    return JSON.parse((data?.value as string | undefined) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

/** Hotspots the Worker AI should search today. */
export function hotspotsToSearch(hotspots: Hotspot[], sweeps: Record<string, string>, now = Date.now()): Hotspot[] {
  const cutoff = now - RECRUIT_COOLDOWN_DAYS * 86_400_000;
  return hotspots
    .filter((h) => h.emailable && h.market && h.pilotsInRange === 0 && h.draftsNear < RECRUIT_ENOUGH_DRAFTS)
    .filter((h) => !sweeps[h.key] || Date.parse(sweeps[h.key]) < cutoff)
    .slice(0, RECRUIT_HOTSPOTS_PER_RUN);
}

interface Found {
  name: string;
  candidate?: Candidate;
  webUrl?: string;
}

/** Finds drone businesses near one hotspot and saves them as drafts. */
export async function recruitNear(
  supabase: SupabaseClient,
  hotspot: Hotspot,
  deadline: number,
): Promise<{ found: number; added: number; notes: string[] }> {
  const notes: string[] = [];
  const market = hotspot.market ? getMarket(hotspot.market) : undefined;
  if (!market) return { found: 0, added: 0, notes: ["Not a country we email."] };
  const area = hotspot.label;
  const found: Found[] = [];
  const seen = new Set<string>();
  const add = (f: Found) => {
    const key = f.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      found.push(f);
    }
  };

  try {
    if (market.code === "uk") for (const c of await companiesHouseNear(area)) add({ name: c.business_name, candidate: c });
    else if (market.code === "ie") for (const c of await croNear(area)) add({ name: c.business_name, candidate: c });
    else if (market.code === "au") {
      const safe = area.replace(/[%,()]/g, "");
      const { data } = await supabase
        .from("prospect_candidates")
        .select("*")
        .eq("country_code", "au")
        .eq("status", "pending")
        .or(`city.ilike.%${safe}%,region.ilike.${safe}`)
        .limit(20);
      for (const c of (data ?? []) as Candidate[]) add({ name: c.business_name, candidate: c });
    }
  } catch (err) {
    notes.push(`Register search: ${err instanceof Error ? err.message : "failed"}`);
  }

  if (process.env.BRAVE_SEARCH_API_KEY) {
    try {
      // One search per hotspot keeps inside the small monthly web search credit.
      for (const url of (await webSearch(`drone services ${area} ${countryName(market.code)}`, market.code)).slice(0, 10)) {
        add({ name: domainOf(url) ?? url, webUrl: url });
      }
    } catch (err) {
      notes.push(`Web search: ${err instanceof Error ? err.message : "failed"}`);
    }
  } else {
    notes.push("Web search skipped: BRAVE_SEARCH_API_KEY is not set.");
  }

  const suppressed = await loadSuppressions(supabase);
  let added = 0;
  let read = 0;
  for (const item of found) {
    if (read >= RECRUIT_SITES_PER_HOTSPOT || Date.now() > deadline) break;
    read++;
    const site = item.webUrl ? await readSiteByUrl(item.webUrl) : item.candidate ? await readWebsite(item.candidate) : "no_website";
    if (typeof site === "string" || !site.email) continue;
    const s = site as SiteRead & { name?: string };
    const domain = domainOf(s.website);
    if (suppressed.has(s.email!.toLowerCase()) || (domain && suppressed.has(domain))) continue;
    const input = rowToProspect({
      country_code: market.code,
      business_name: item.candidate?.business_name ?? s.name ?? item.name,
      legal_form: item.candidate?.legal_form ?? (s.companyHint ? "company" : "unknown"),
      company_number: item.candidate?.company_number ?? "",
      licence_ref: item.candidate?.licence_ref ?? "",
      city: item.candidate?.city ?? area,
      region: item.candidate?.region ?? "",
      website: s.website,
      business_email: s.email!,
      email_source_url: s.emailSource ?? "",
      phone: "",
      specialties: s.specialties.join(";"),
      summary: s.summary ?? "",
      sources: [item.candidate?.source_url ?? "", ...s.pages].join(" "),
    });
    if ("error" in input) continue;
    const { error } = await supabase.from("prospects").insert(input);
    // A duplicate (same email or website) is already a draft: fine.
    if (!error) added++;
    else if (error.code !== "23505") notes.push(`${item.name}: ${error.message}`);
  }
  return { found: found.length, added, notes };
}

function describe(h: Hotspot): string {
  const bits = [
    h.briefs ? `${h.briefs} job${h.briefs === 1 ? "" : "s"} on the site` : "",
    h.radar ? `${h.radar} social post${h.radar === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  return `${h.label} (${h.isoCode.toUpperCase()}): ${bits.join(" + ")}, ${h.pilotsInRange} pilot${h.pilotsInRange === 1 ? "" : "s"} in range`;
}

export async function runDemandRecruit(supabase: SupabaseClient, log: RunLog, deadline: number): Promise<RecruitReport> {
  const map = await buildDemandMap(supabase, { deadline: Math.min(deadline, Date.now() + 25_000) });
  const top = map.hotspots.slice(0, 5);
  await log.add(
    "demand",
    "done",
    top.length
      ? `Where jobs are appearing: ${top.map(describe).join("; ")}.${map.unplaced ? ` ${map.unplaced} signals have no town yet.` : ""}`
      : "No job briefs or Radar finds with a town in the last few weeks.",
  );

  const blocked = map.hotspots.filter((h) => !h.emailable && h.pilotsInRange === 0).slice(0, 5);
  if (blocked.length) {
    await log.add(
      "demand",
      "skipped",
      `Demand where cold email is not allowed or not open, so no emails: ${blocked.map((h) => `${h.label} (${h.isoCode.toUpperCase()})`).join(", ")}.`,
    );
  }

  const sweeps = await loadSweeps(supabase);
  const targets = hotspotsToSearch(map.hotspots, sweeps);
  const searched: RecruitReport["searched"] = [];
  for (const h of targets) {
    if (Date.now() > deadline - 20_000) {
      await log.add("demand", "skipped", `Out of time before searching ${h.label}; next run.`);
      break;
    }
    try {
      const result = await recruitNear(supabase, h, Math.min(deadline - 15_000, Date.now() + 60_000));
      sweeps[h.key] = new Date().toISOString();
      searched.push({ hotspot: h.label, ...result });
      await log.add(
        "demand",
        result.notes.length && !result.added ? "failed" : "done",
        `Searched for pilots near ${h.label} (${h.isoCode.toUpperCase()}): ${result.found} businesses found, ${result.added} new draft profiles. They are emailed first once they pass the legal check.${result.notes.length ? ` Notes: ${result.notes.slice(0, 2).join("; ")}` : ""}`,
      );
    } catch (err) {
      await log.add("demand", "failed", `Search near ${h.label} failed: ${err instanceof Error ? err.message : "error"}`);
    }
  }
  if (searched.length) {
    await supabase.from("outreach_state").upsert({ key: SWEEPS_KEY, value: JSON.stringify(sweeps) }, { onConflict: "key" });
  }
  return { map, searched };
}
