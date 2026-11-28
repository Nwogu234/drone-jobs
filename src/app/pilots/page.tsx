import type { Metadata } from "next";
import Link from "next/link";
import PilotDirectory from "@/components/PilotDirectory";
import { getMarket } from "@/config/markets";
import { getService } from "@/config/services";
import { getPublicClient } from "@/lib/supabase";
import { PUBLIC_PILOT_COLUMNS, type PublicPilot } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Commercial Drone Pilot Directory: Licensed & Insured Operators",
  description:
    "Search licensed, insured commercial drone pilots by country, service specialty and verification status. See licence tiers, drone gear and travel radius, then request a quote.",
  alternates: { canonical: "/pilots" },
};

async function loadPilots(): Promise<PublicPilot[]> {
  const supabase = getPublicClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("pilots")
    .select(PUBLIC_PILOT_COLUMNS)
    .eq("is_verified", true)
    .order("is_pro", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1000);
  if (error) {
    console.error("[pilots] failed to load directory:", error.message);
    return [];
  }
  return (data ?? []) as unknown as PublicPilot[];
}

export default async function PilotsPage({
  searchParams,
}: {
  searchParams?: { country?: string; service?: string; status?: string };
}) {
  const pilots = await loadPilots();
  const initialCountry = getMarket(searchParams?.country)?.code ?? "";
  const initialService = getService(searchParams?.service)?.slug ?? "";
  const initialStatus =
    searchParams?.status === "pro" || searchParams?.status === "verified"
      ? searchParams.status
      : "all";

  return (
    <div className="container-page py-10 lg:py-14">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Public pilot directory</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Licensed, insured commercial drone pilots
          </h1>
          <p className="mt-3 max-w-2xl text-base text-slate-300">
            Filter by country, service and status. Every pilot lists their licence tier, drone
            gear and travel radius. Requesting a quote is free.
          </p>
        </div>
        <Link href="/join" className="btn-amber shrink-0">
          List your business free
        </Link>
      </div>

      <div className="mt-8">
        <PilotDirectory
          pilots={pilots}
          initialCountry={initialCountry}
          initialService={initialService}
          initialStatus={initialStatus}
        />
      </div>
    </div>
  );
}
