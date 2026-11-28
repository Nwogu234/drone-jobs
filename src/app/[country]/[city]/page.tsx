import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SeoLanding from "@/components/SeoLanding";
import { MARKET_LIST, getCity, getMarket } from "@/config/markets";
import { landingDescription, landingPath, landingTitle } from "@/lib/seo";

export const dynamicParams = false;

interface PageProps {
  params: { country: string; city: string };
}

export function generateStaticParams() {
  return MARKET_LIST.flatMap((market) =>
    market.cities.map((city) => ({ country: market.code, city: city.slug })),
  );
}

export function generateMetadata({ params }: PageProps): Metadata {
  const market = getMarket(params.country);
  const city = market ? getCity(market, params.city) : undefined;
  if (!market || !city) return {};
  const context = { market, city };
  const title = landingTitle(context);
  const description = landingDescription(context);
  const canonical = landingPath(context);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website" },
  };
}

export default function CityPage({ params }: PageProps) {
  const market = getMarket(params.country);
  const city = market ? getCity(market, params.city) : undefined;
  if (!market || !city) notFound();
  return <SeoLanding market={market} city={city} />;
}
