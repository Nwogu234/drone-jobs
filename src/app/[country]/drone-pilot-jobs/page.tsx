import { DEFAULT_OG_IMAGES } from "@/config/site";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PilotJobsLanding, { pilotJobsDescription, pilotJobsTitle } from "@/components/PilotJobsLanding";
import { MARKET_CODES, getMarket } from "@/config/markets";
import { pilotJobsPath } from "@/lib/country-guides";

export const dynamicParams = false;

interface PageProps {
  params: { country: string };
}

export function generateStaticParams() {
  return MARKET_CODES.map((country) => ({ country }));
}

export function generateMetadata({ params }: PageProps): Metadata {
  const market = getMarket(params.country);
  if (!market) return {};
  const title = pilotJobsTitle(market);
  const description = pilotJobsDescription(market);
  const path = pilotJobsPath(market);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type: "website", images: DEFAULT_OG_IMAGES },
  };
}

export default function CountryPilotJobsPage({ params }: PageProps) {
  const market = getMarket(params.country);
  if (!market) notFound();
  return <PilotJobsLanding market={market} />;
}
