import { NextResponse } from "next/server";
import { getMarket } from "@/config/markets";
import { getService } from "@/config/services";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { addLeadToCampaign, isInstantlyConfigured } from "@/lib/instantly";
import {
  FOUNDER_OFFER,
  claimUrl,
  commissionFreeUntil,
  emailEligibility,
  toCsv,
  unsubscribeUrl,
  type Prospect,
} from "@/lib/outreach";
import { loadSuppressions } from "@/lib/outreach-db";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const COLUMNS = [
  "email",
  "company_name",
  "website",
  "country",
  "city",
  "services",
  "regulator",
  "claim_url",
  "unsubscribe_url",
  "founder_credits",
  "commission_free_until",
] as const;

function variables(p: Prospect): Record<(typeof COLUMNS)[number], string> {
  const market = getMarket(p.country_code);
  const services = p.specialties.map((s) => getService(s)?.shortName.toLowerCase() ?? s);
  return {
    email: p.business_email ?? "",
    company_name: p.business_name,
    website: p.website ?? "",
    country: market?.name ?? p.country_code,
    city: p.city ?? "",
    services: services.length ? services.slice(0, 3).join(", ") : "drone work",
    regulator: market?.regulatorShort ?? "",
    claim_url: claimUrl(p.id),
    unsubscribe_url: unsubscribeUrl(p.id),
    founder_credits: String(FOUNDER_OFFER.founderCredits),
    commission_free_until: commissionFreeUntil(),
  };
}

/**
 * Takes the next batch of prospects that may legally be emailed, hands them to
 * the sending tool (Instantly API, or a CSV download) and marks them emailed.
 * Instantly runs the follow-ups and stops on reply, claim or opt-out.
 */
export async function POST(request: Request) {
  if (!isAdminAuthenticated()) return NextResponse.redirect(new URL("/admin", request.url), 303);
  const form = await request.formData().catch(() => null);
  const country = String(form?.get("country") ?? "");
  const limit = Math.min(Math.max(Number(form?.get("limit")) || 50, 1), 500);
  const mode = form?.get("mode") === "instantly" && isInstantlyConfigured() ? "instantly" : "csv";

  const supabase = getServiceClient();
  let query = supabase.from("prospects").select("*").eq("status", "ready").order("created_at").limit(2000);
  if (country) query = query.eq("country_code", country);
  const [{ data, error }, suppressed] = await Promise.all([query, loadSuppressions(supabase)]);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  const batch = ((data ?? []) as Prospect[]).filter((p) => emailEligibility(p, suppressed).ok).slice(0, limit);
  const sent: Prospect[] = [];
  const failures: string[] = [];

  if (mode === "instantly") {
    for (const p of batch) {
      const v = variables(p);
      const result = await addLeadToCampaign({
        email: v.email,
        companyName: v.company_name,
        website: p.website,
        variables: v,
      });
      if (result.ok) sent.push(p);
      else failures.push(`${p.business_name}: ${result.error}`);
    }
  } else {
    sent.push(...batch);
  }

  if (sent.length) {
    const { error: updateError } = await supabase
      .from("prospects")
      .update({ status: "emailed", emailed_at: new Date().toISOString(), email_count: 1 })
      .in(
        "id",
        sent.map((p) => p.id),
      );
    if (updateError) console.error("[outreach] could not mark batch emailed", updateError.message);
  }

  if (mode === "instantly") {
    const params = new URLSearchParams({ pushed: String(sent.length) });
    if (failures.length) params.set("problems", failures.slice(0, 5).join("; "));
    return NextResponse.redirect(new URL(`/admin/outreach?${params}`, request.url), 303);
  }

  const csv = toCsv(
    [...COLUMNS],
    sent.map((p) => {
      const v = variables(p);
      return COLUMNS.map((c) => v[c]);
    }),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="outreach-batch-${country || "all"}-${stamp}.csv"`,
    },
  });
}
