import { DEFAULT_OG_IMAGES } from "@/config/site";
import type { Metadata } from "next";
import Link from "next/link";
import GuideHero from "@/components/GuideHero";
import JsonLd from "@/components/JsonLd";
import { GUIDES } from "@/config/guides";
import { breadcrumbSchema } from "@/lib/schema";
import type { Crumb } from "@/lib/seo";

const title = "Drone Guides: Prices, Rules and Hiring a Drone Pilot";
const description =
  "Straight answers on drone survey prices, hiring a licensed drone pilot, drone laws and certification, starting a drone business and finding drone pilot jobs.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/guides" },
  openGraph: { title, description, url: "/guides", type: "website", images: DEFAULT_OG_IMAGES },
};

export default function GuidesPage() {
  const crumbs: Crumb[] = [
    { name: "Home", path: "/" },
    { name: "Guides", path: "/guides" },
  ];
  const groups = [
    { audience: "clients" as const, heading: "For clients hiring a drone pilot" },
    { audience: "pilots" as const, heading: "For drone pilots" },
  ];
  return (
    <>
      <JsonLd data={breadcrumbSchema(crumbs)} />
      <GuideHero
        crumbs={crumbs}
        eyebrow="Guides"
        title="Drone guides"
        intro="Prices, rules and practical checklists for anyone hiring a drone pilot, and for pilots looking for paid work."
      />
      {groups.map((group) => (
        <section key={group.audience} className="container-page section-pad">
          <p className={`eyebrow ${group.audience === "pilots" ? "eyebrow-amber" : ""}`}>{group.heading}</p>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {GUIDES.filter((g) => g.audience === group.audience).map((g) => (
              <li key={g.slug} className="card p-5">
                <h2 className="text-lg font-bold text-white">
                  <Link href={`/guides/${g.slug}`} className="hover:text-brand-300">
                    {g.heading}
                  </Link>
                </h2>
                <p className="mt-2 text-sm text-slate-400">{g.description}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
