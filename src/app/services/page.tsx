import { DEFAULT_OG_IMAGES } from "@/config/site";
import type { Metadata } from "next";
import Link from "next/link";
import GuideHero from "@/components/GuideHero";
import JsonLd from "@/components/JsonLd";
import ServiceArt from "@/components/ServiceArt";
import { MARKET_LIST } from "@/config/markets";
import { SERVICE_LIST } from "@/config/services";
import { breadcrumbSchema } from "@/lib/schema";
import type { Crumb } from "@/lib/seo";

const title = "Commercial Drone Services | Inspections, Surveys & Aerial Media";
const description = `Every commercial drone service on the desk: roof inspections, thermal and solar surveys, construction mapping, aerial photography and LiDAR, in ${MARKET_LIST.length} countries.`;

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/services" },
  openGraph: { title, description, url: "/services", type: "website", images: DEFAULT_OG_IMAGES },
};

export default function ServicesPage() {
  const crumbs: Crumb[] = [
    { name: "Home", path: "/" },
    { name: "Services", path: "/services" },
  ];
  return (
    <>
      <JsonLd data={breadcrumbSchema(crumbs)} />
      <GuideHero
        crumbs={crumbs}
        eyebrow="Services"
        title="Commercial drone services"
        intro="Pick the job and we send your brief to licensed, insured pilots near the site. Free to request, and you pay the pilot directly."
      />
      <section className="container-page section-pad">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICE_LIST.map((s) => (
            <li key={s.slug} className="card overflow-hidden">
              <ServiceArt slug={s.slug} className="h-32 w-full" />
              <div className="p-5">
                <h2 className="text-lg font-bold text-white">
                  <Link href={`/services/${s.slug}`} className="hover:text-brand-300">
                    {s.name}
                  </Link>
                </h2>
                <p className="mt-2 text-sm text-slate-300">{s.summary}</p>
                <Link href={`/services/${s.slug}`} className="prose-link tap mt-2 inline-block text-sm">
                  {s.shortName} by country →
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
