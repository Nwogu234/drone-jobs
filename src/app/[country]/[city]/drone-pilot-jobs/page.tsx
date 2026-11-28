import { DEFAULT_OG_IMAGES } from "@/config/site";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PilotJobsLanding, { pilotJobsDescription, pilotJobsTitle } from "@/components/PilotJobsLanding";
import { MARKET_LIST, allPlaces, getCity, getMarket } from "@/config/markets";
import { pilotJobsPath } from "@/lib/country-guides";

export const dynamicParams = false;

interface PageProps {
  params: { country: string; city: string };
}

export function generateStaticParams() {
  return MARKET_LIST.flatMap((market) =>
    allPlaces(market).map((city) => ({ country: market.code, city: city.slug })),
  );
}

export function generateMetadata({ params }: PageProps): Metadata {
  const market = getMarket(params.country);
  const city = market ? getCity(market, params.city) : undefined;
  if (!market || !city) return {};
  const title = pilotJobsTitle(market, city);
  const description = pilotJobsDescription(market, city);
  const path = pilotJobsPath(market, city);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type: "website", images: DEFAULT_OG_IMAGES },
  };
}

export default function CityPilotJobsPage({ params }: PageProps) {
  const market = getMarket(params.country);
  const city = market ? getCity(market, params.city) : undefined;
  if (!market || !city) notFound();
  return <PilotJobsLanding market={market} city={city} />;
}
