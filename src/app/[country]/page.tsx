import { DEFAULT_OG_IMAGES } from "@/config/site";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SeoLanding from "@/components/SeoLanding";
import { MARKET_CODES, getMarket } from "@/config/markets";
import { landingDescription, landingPath, landingTitle } from "@/lib/seo";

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
  const context = { market };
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

export default function CountryPage({ params }: PageProps) {
  const market = getMarket(params.country);
  if (!market) notFound();
  return <SeoLanding market={market} />;
}
