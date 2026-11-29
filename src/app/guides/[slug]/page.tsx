import { DEFAULT_OG_IMAGES } from "@/config/site";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import FaqList from "@/components/FaqList";
import FoundingBanner from "@/components/FoundingBanner";
import GuideHero from "@/components/GuideHero";
import JsonLd from "@/components/JsonLd";
import { GUIDES, getGuide } from "@/config/guides";
import { articleSchema, breadcrumbSchema, faqSchema } from "@/lib/schema";
import type { Crumb } from "@/lib/seo";

export const dynamicParams = false;

interface PageProps {
  params: { slug: string };
}

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export function generateMetadata({ params }: PageProps): Metadata {
  const guide = getGuide(params.slug);
  if (!guide) return {};
  const path = `/guides/${guide.slug}`;
  return {
    title: { absolute: guide.title },
    description: guide.description,
    alternates: { canonical: path },
    openGraph: {
      title: guide.title,
      description: guide.description,
      url: path,
      type: "article",
      publishedTime: guide.published,
      modifiedTime: guide.updated ?? guide.published,
      images: DEFAULT_OG_IMAGES,
    },
  };
}

function formatDate(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function GuidePage({ params }: PageProps) {
  const guide = getGuide(params.slug);
  if (!guide) notFound();
  const path = `/guides/${guide.slug}`;
  const pilots = guide.audience === "pilots";
  const crumbs: Crumb[] = [
    { name: "Home", path: "/" },
    { name: "Guides", path: "/guides" },
    { name: guide.heading, path },
  ];
  // Skip guides the related links already list, so "Read next" never shows one twice.
  const others = GUIDES.filter(
    (g) => g.slug !== guide.slug && g.audience === guide.audience && !guide.related.some((l) => l.href === `/guides/${g.slug}`),
  );
  const joinHref = guide.related.find((l) => l.href.startsWith("/join?"))?.href;

  return (
    <>
      <JsonLd
        data={[
          articleSchema({
            path,
            headline: guide.title,
            description: guide.description,
            datePublished: guide.published,
            dateModified: guide.updated,
          }),
          faqSchema(path, guide.faqs),
          breadcrumbSchema(crumbs),
        ]}
      />
      <GuideHero
        crumbs={crumbs}
        tone={pilots ? "amber" : "cyan"}
        eyebrow={`Guide · ${formatDate(guide.updated ?? guide.published)}`}
        title={guide.heading}
        intro={guide.description}
      />

      <article className="container-page section-pad">
        <div className="max-w-3xl">
          {guide.sections.map((section) => (
            <section key={section.heading} className="mb-10">
              <h2 className="text-2xl font-bold text-white">{section.heading}</h2>
              {section.paragraphs.map((p) => (
                <p key={p.slice(0, 40)} className="mt-4 leading-relaxed text-slate-300">
                  {p}
                </p>
              ))}
              {section.bullets && (
                <ul className="mt-4 space-y-2.5 text-slate-300">
                  {section.bullets.map((b) => (
                    <li key={b} className="flex gap-2.5">
                      <span className={pilots ? "text-amber-300" : "text-brand-300"}>→</span>
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          <div className="card p-5">
            {pilots ? (
              <>
                <p className="font-bold text-white">Get drone job briefs in your inbox</p>
                <p className="mt-1 text-sm text-slate-300">
                  List your services free and get every brief inside your travel radius.
                </p>
                <Link href="/join" className="btn-amber mt-4">
                  List my drone services →
                </Link>
              </>
            ) : (
              <>
                <p className="font-bold text-white">Ready to get quotes?</p>
                <p className="mt-1 text-sm text-slate-300">
                  Send one brief and get up to 3 quotes from licensed, insured pilots near your site.
                </p>
                <Link href="/#quote" className="btn-primary mt-4">
                  Get my quotes
                </Link>
              </>
            )}
          </div>
        </div>
      </article>

      <section className="container-page section-pad">
        <p className={`eyebrow ${pilots ? "eyebrow-amber" : ""}`}>FAQ</p>
        <h2 className="section-title mt-2">Common questions</h2>
        <FaqList faqs={guide.faqs} />
      </section>

      <section className="container-page section-pad">
        <p className={`eyebrow ${pilots ? "eyebrow-amber" : ""}`}>Read next</p>
        <ul className="mt-4 grid gap-x-6 text-sm sm:grid-cols-2 sm:gap-y-2">
          {guide.related.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="prose-link tap">
                {link.label}
              </Link>
            </li>
          ))}
          {others.map((g) => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`} className="prose-link tap">
                {g.heading}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {pilots && (
        <section className="container-page pb-10 pt-4 sm:pb-16">
          <FoundingBanner joinHref={joinHref} />
        </section>
      )}
    </>
  );
}
