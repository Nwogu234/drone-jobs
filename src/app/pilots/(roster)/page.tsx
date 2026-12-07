import type { Metadata } from "next";
import Link from "next/link";
import { isTestName } from "@/config/test-data";
import HeroBackdrop from "@/components/HeroBackdrop";
import PilotDirectory, { type CardWork } from "@/components/PilotDirectory";
import { getMarket } from "@/config/markets";
import { getService } from "@/config/services";
import { loadPortfolios } from "@/lib/portfolio";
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
    .from("pilot_directory")
    .select(PUBLIC_PILOT_COLUMNS)
    .order("is_pro", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1000);
  if (error) {
    console.error("[pilots] failed to load directory:", error.message);
    return [];
  }
  // Pilots made by outside testers never show to real visitors.
  return ((data ?? []) as unknown as PublicPilot[]).filter((p) => !isTestName(p.business_name));
}

export default async function PilotsPage({
  searchParams,
}: {
  searchParams?: { country?: string; service?: string; status?: string; licence?: string };
}) {
  const pilots = await loadPilots();
  const portfolios = await loadPortfolios(
    null,
    pilots.map((p) => p.id),
  );
  const work: Record<string, CardWork> = {};
  portfolios.forEach((items, id) => {
    work[id] = { count: items.length, thumbs: items.slice(0, 3).map((i) => ({ url: i.thumb_url, video: i.kind === "video" })) };
  });
  const initialCountry = getMarket(searchParams?.country)?.code ?? "";
  const initialService = getService(searchParams?.service)?.slug ?? "";
  const initialStatus =
    searchParams?.status === "pro" || searchParams?.status === "verified"
      ? searchParams.status
      : "all";

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-96" aria-hidden="true">
        <HeroBackdrop />
      </div>
    <div className="container-page relative pb-10 pt-6 lg:py-14">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow hidden sm:block">Pilot roster</p>
          <h1 className="text-[2.125rem] font-extrabold leading-[1.1] tracking-tight text-white sm:mt-3 sm:text-4xl">
            <span className="sm:hidden">
              Licensed, insured
              <br />
              drone pilots
            </span>
            <span className="hidden sm:inline">Licensed, insured commercial drone pilots</span>
          </h1>
          <p className="mt-3 text-base text-slate-300 sm:hidden">
            {pilots.length > 0
              ? "Pick a pilot below, or tap for free quotes."
              : "Our first pilots are joining now. Send a brief and we will find you one."}
          </p>
          <p className="mt-3 hidden max-w-2xl text-base text-slate-300 sm:block">
            Filter by country, service and status. Every pilot lists their licence tier, drone
            gear and travel radius. Requesting a quote is free.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
          <Link
            href={initialCountry ? `/${initialCountry}#quote` : "/#quote"}
            data-primary-cta
            className="btn-primary !min-h-[56px] sm:hidden"
          >
            Get my quotes
          </Link>
          <Link href="/join" className="tap justify-center text-sm font-medium text-amber-300 sm:hidden">
            Pilot? List your business free →
          </Link>
          <Link href="/join" className="btn-amber hidden sm:inline-flex">
            List your business free
          </Link>
        </div>
      </div>

      <div className="mt-6 sm:mt-8">
        <PilotDirectory
          pilots={pilots}
          initialCountry={initialCountry}
          initialService={initialService}
          initialStatus={initialStatus}
          initialLicence={(searchParams?.licence ?? "").slice(0, 80)}
          work={work}
        />
      </div>
    </div>
    </div>
  );
}
