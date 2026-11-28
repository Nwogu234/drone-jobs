import type { Metadata } from "next";
import Link from "next/link";
import AutoBidSettings, { type RuleDraft } from "@/components/AutoBidSettings";
import { getMarket } from "@/config/markets";
import { SERVICES, getPriceRange, getService, isServiceSlug, URGENCY_OPTIONS } from "@/config/services";
import { formatBidPrice, pilotFromToken } from "@/lib/bids";
import { briefReference } from "@/lib/brief-text";
import { ConfigError, getServiceClient } from "@/lib/supabase";
import type { Bid, JobBrief, PilotBidRule } from "@/lib/types";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  title: "Automatic bids",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(
    new Date(value),
  );
}

function ExpiredLink() {
  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center py-16">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <p className="readout-label">Link not recognised</p>
        <h1 className="mt-2 text-2xl font-bold text-white">This link has expired</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Private links stop working when a newer one is sent. Ask for a fresh link and we will
          email it to the address you signed up with.
        </p>
        <Link href="/pilot/bids" className="btn-primary mt-6">
          Email me a new link
        </Link>
      </div>
    </div>
  );
}

export default async function PilotBidsPage({ params }: { params: { token: string } }) {
  let supabase;
  try {
    supabase = getServiceClient();
  } catch (error) {
    if (error instanceof ConfigError) return <ExpiredLink />;
    throw error;
  }
  const pilot = await pilotFromToken(supabase, params.token);
  if (!pilot) return <ExpiredLink />;
  const market = getMarket(pilot.country_code);
  if (!market) return <ExpiredLink />;

  const [{ data: ruleRows }, { data: bidRows }] = await Promise.all([
    supabase.from("pilot_bid_rules").select("*").eq("pilot_id", pilot.id),
    supabase
      .from("bids")
      .select("*")
      .eq("pilot_id", pilot.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  const rules = (ruleRows ?? []) as PilotBidRule[];
  const bids = (bidRows ?? []) as Bid[];
  const briefIds = bids.map((b) => b.brief_id);
  const { data: briefRows } = briefIds.length
    ? await supabase.from("job_briefs").select("id, service_slug, job_location_query, created_at").in("id", briefIds)
    : { data: [] };
  const briefsById = new Map(
    ((briefRows ?? []) as Pick<JobBrief, "id" | "service_slug" | "job_location_query">[]).map((b) => [b.id, b]),
  );

  // The pilot's own services first, then the rest.
  const slugs = [
    ...pilot.specialties.filter(isServiceSlug),
    ...Object.keys(SERVICES).filter((s) => !pilot.specialties.includes(s)),
  ].filter(isServiceSlug);
  const allUrgencies = URGENCY_OPTIONS.map((u) => u.value as string);
  const drafts: RuleDraft[] = slugs.map((slug) => {
    const rule = rules.find((r) => r.service_slug === slug);
    const suggested = getPriceRange(slug, market.code);
    return {
      service_slug: slug,
      name: SERVICES[slug].shortName,
      isSpecialty: pilot.specialties.includes(slug),
      suggested,
      is_active: rule?.is_active ?? false,
      price_from: rule ? String(rule.price_from || "") : String(suggested.from),
      price_to: rule ? (rule.price_to ? String(rule.price_to) : "") : String(suggested.to),
      max_distance_km: rule?.max_distance_km ? String(rule.max_distance_km) : "",
      urgencies: rule?.urgencies?.length ? rule.urgencies : allUrgencies,
      message: rule?.message ?? "",
    };
  });

  return (
    <div className="container-page py-8 lg:py-14">
      <p className="eyebrow">Pilot desk · {pilot.business_name}</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
        Automatic bids
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-300">
        Set your usual price once. When a client sends a brief that fits, your quote is on their
        screen the moment they press send, before anyone replying by hand. You still get the
        client&apos;s details by email to follow up.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <AutoBidSettings
          token={params.token}
          currency={market.currency}
          radiusKm={pilot.travel_radius_km ?? 50}
          drafts={drafts}
          urgencyOptions={URGENCY_OPTIONS.map((u) => ({ value: u.value, label: u.label }))}
        />

        <aside className="space-y-4">
          <div className="card p-5">
            <p className="readout-label">Your bids</p>
            {bids.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">
                No automatic bids yet. Switch a service on and your quotes will show here.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-800">
                {bids.map((bid) => {
                  const brief = briefsById.get(bid.brief_id);
                  return (
                    <li key={bid.id} className="py-2.5 text-sm">
                      <p className="font-semibold text-white">
                        {getService(brief?.service_slug)?.shortName ?? "Job"} in{" "}
                        {brief?.job_location_query ?? "a nearby site"}
                      </p>
                      <p className="text-slate-400">
                        {formatBidPrice(bid.price_from, bid.price_to, pilot.country_code)} ·{" "}
                        {formatDate(bid.created_at)} UTC ·{" "}
                        <span className="readout text-xs">{briefReference(bid.brief_id)}</span>
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="card p-5 text-sm leading-relaxed text-slate-400">
            <p className="readout-label">About this page</p>
            <p className="mt-2">
              This link is private to you, so bookmark it and do not share it. Anyone with the link
              can change your quotes. Lost it? Ask for a new one on the{" "}
              <Link href="/pilot/bids" className="prose-link">
                automatic bids page
              </Link>{" "}
              and the old link stops working.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
