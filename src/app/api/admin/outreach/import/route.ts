import { NextResponse } from "next/server";
import { isDispatchAdmin } from "@/lib/admin-auth";
import { IMPORT_COLUMNS, parseCsv, rowToProspect, type ProspectInput } from "@/lib/outreach";
import { loadSuppressions, selectAll } from "@/lib/outreach-db";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function back(request: Request, params: Record<string, string | number>) {
  const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  return NextResponse.redirect(new URL(`/admin/outreach?${query}`, request.url), 303);
}

/** Imports pre-built profiles from a CSV (see /api/admin/outreach/template). */
export async function POST(request: Request) {
  if (!(await isDispatchAdmin())) return NextResponse.redirect(new URL("/admin", request.url), 303);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  let text = typeof form?.get("csv") === "string" ? String(form?.get("csv")) : "";
  if (file && typeof file === "object" && "text" in file && file.size > 0) {
    if (file.size > 5 * 1024 * 1024) return back(request, { error: "File is over 5 MB." });
    text = await file.text();
  }
  const rows = parseCsv(text);
  if (rows.length < 2) return back(request, { error: "No rows found. Include the header row." });

  const header = rows[0].map((h) => h.trim().toLowerCase());
  if (!header.includes("country_code") || !header.includes("business_name")) {
    return back(request, { error: `Header must include ${IMPORT_COLUMNS.join(", ")}.` });
  }

  try {
    const supabase = getServiceClient();
    const [suppressed, existing, pilots] = await Promise.all([
      loadSuppressions(supabase),
      selectAll<{ id: string; business_email: string | null; website_domain: string | null; country_code: string }>((from, to) =>
        supabase.from("prospects").select("id, business_email, website_domain, country_code").order("id").range(from, to),
      ),
      selectAll<{ id: string; email: string | null }>((from, to) =>
        supabase.from("pilots").select("id, email").order("id").range(from, to),
      ),
    ]);
    const seenEmails = new Set<string>(
      [...existing.map((p) => p.business_email), ...pilots.map((p) => p.email)]
        .filter((e): e is string => Boolean(e))
        .map((e) => e.toLowerCase()),
    );
    const seenDomains = new Set<string>(
      existing.filter((p) => p.website_domain).map((p) => `${p.country_code}:${p.website_domain}`),
    );

    const toInsert: ProspectInput[] = [];
    const problems: string[] = [];
    let duplicates = 0;
    let optedOut = 0;
    rows.slice(1).forEach((cells, index) => {
      const record = Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]));
      const result = rowToProspect(record);
      if ("error" in result) {
        problems.push(`row ${index + 2}: ${result.error}`);
        return;
      }
      const email = result.business_email;
      const domain = result.website_domain;
      if ((email && suppressed.has(email)) || (domain && suppressed.has(domain))) {
        optedOut++;
        return;
      }
      if ((email && seenEmails.has(email)) || (domain && seenDomains.has(`${result.country_code}:${domain}`))) {
        duplicates++;
        return;
      }
      if (email) seenEmails.add(email);
      if (domain) seenDomains.add(`${result.country_code}:${domain}`);
      toInsert.push(result);
    });

    for (let i = 0; i < toInsert.length; i += 500) {
      const { error } = await supabase.from("prospects").insert(toInsert.slice(i, i + 500));
      if (error) throw new Error(error.message);
    }

    return back(request, {
      imported: toInsert.length,
      duplicates,
      opted_out: optedOut,
      ...(problems.length ? { problems: problems.slice(0, 8).join("; ") } : {}),
    });
  } catch (error) {
    return back(request, { error: error instanceof Error ? error.message : "Import failed." });
  }
}
