import { DEFAULT_OG_IMAGES } from "@/config/site";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SeoLanding from "@/components/SeoLanding";
import { MARKET_LIST, allPlaces, getCity, getMarket, type City, type Market } from "@/config/markets";
import { SERVICE_SLUGS, getService, type Service } from "@/config/services";
import { landingDescription, landingPath, landingTitle } from "@/lib/seo";

export const dynamicParams = false;

interface PageProps {
  /**
   * The second segment is a city ("/uk/london") or, for country-wide service
   * pages, a service ("/uk/roof-inspection"). City and service slugs never clash.
   */
  params: { country: string; city: string };
}

export function generateStaticParams() {
  return MARKET_LIST.flatMap((market) => [
    ...allPlaces(market).map((city) => ({ country: market.code, city: city.slug })),
    ...SERVICE_SLUGS.map((service) => ({ country: market.code, city: service })),
  ]);
}

function resolve(params: PageProps["params"]):
  | { market: Market; city?: City; service?: Service }
  | undefined {
  const market = getMarket(params.country);
  if (!market) return undefined;
  const city = getCity(market, params.city);
  if (city) return { market, city };
  const service = getService(params.city);
  if (service) return { market, service };
  return undefined;
}

export function generateMetadata({ params }: PageProps): Metadata {
  const context = resolve(params);
  if (!context) return {};
  const title = landingTitle(context);
  const description = landingDescription(context);
  const canonical = landingPath(context);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website", images: DEFAULT_OG_IMAGES },
  };
}

export default function CityOrServicePage({ params }: PageProps) {
  const context = resolve(params);
  if (!context) notFound();
  return <SeoLanding {...context} />;
}
