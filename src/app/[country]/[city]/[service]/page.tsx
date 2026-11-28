import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SeoLanding from "@/components/SeoLanding";
import { MARKET_LIST, getCity, getMarket } from "@/config/markets";
import { SERVICE_SLUGS, getService } from "@/config/services";
import { landingDescription, landingPath, landingTitle } from "@/lib/seo";

export const dynamicParams = false;

interface PageProps {
  params: { country: string; city: string; service: string };
}

export function generateStaticParams() {
  return MARKET_LIST.flatMap((market) =>
    market.cities.flatMap((city) =>
      SERVICE_SLUGS.map((service) => ({ country: market.code, city: city.slug, service })),
    ),
  );
}

export function generateMetadata({ params }: PageProps): Metadata {
  const market = getMarket(params.country);
  const city = market ? getCity(market, params.city) : undefined;
  const service = getService(params.service);
  if (!market || !city || !service) return {};
  const context = { market, city, service };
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

export default function ServiceCityPage({ params }: PageProps) {
  const market = getMarket(params.country);
  const city = market ? getCity(market, params.city) : undefined;
  const service = getService(params.service);
  if (!market || !city || !service) notFound();
  return <SeoLanding market={market} city={city} service={service} />;
}
