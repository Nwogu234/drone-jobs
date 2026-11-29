import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import FaqList from "@/components/FaqList";
import GuideHero from "@/components/GuideHero";
import JsonLd from "@/components/JsonLd";
import ServiceArt from "@/components/ServiceArt";
import { MARKET_LIST, allPlaces } from "@/config/markets";
import { SERVICE_CONTENT } from "@/config/service-content";
import { SERVICE_LIST, SERVICE_SLUGS, formatPriceRange, getService, type Service } from "@/config/services";
import { SITE, absoluteUrl, DEFAULT_OG_IMAGES } from "@/config/site";
import { breadcrumbSchema, faqSchema } from "@/lib/schema";
import { capitalize, hasServicePage, type Crumb, type Faq } from "@/lib/seo";
import { withArticle } from "@/lib/brief-text";

export const dynamicParams = false;

interface PageProps {
  params: { service: string };
}

export function generateStaticParams() {
  return SERVICE_SLUGS.map((service) => ({ service }));
}

function title(service: Service) {
  return `${capitalize(service.keyword)} | Get Quotes from Licensed Drone Pilots`;
}

export function generateMetadata({ params }: PageProps): Metadata {
  const service = getService(params.service);
  if (!service) return {};
  const path = `/services/${service.slug}`;
  return {
    title: { absolute: title(service) },
    description: `${service.summary} Compare quotes from licensed, insured pilots in ${MARKET_LIST.length} countries.`,
    alternates: { canonical: path },
    openGraph: { title: title(service), description: service.summary, url: path, type: "website", images: DEFAULT_OG_IMAGES },
  };
}

export default function ServiceHubPage({ params }: PageProps) {
  const service = getService(params.service);
  if (!service) notFound();
  const path = `/services/${service.slug}`;
  const content = SERVICE_CONTENT[service.slug];
  const crumbs: Crumb[] = [
    { name: "Home", path: "/" },
    { name: "Services", path: "/services" },
    { name: service.shortName, path },
  ];
  const faqs: Faq[] = [
    {
      question: `What is a ${service.keyword}?`,
      answer: content.explainer,
    },
    {
      question: `What do I receive after ${withArticle(service.shortName.toLowerCase())}?`,
      answer: `Standard deliverables are: ${service.deliverables.join("; ")}. ${service.typicalTurnaround}.`,
    },
    ...content.faqs.map((faq) => ({
      question: faq.question.replace(/ in \{place\}/g, "").replace(/\{place\}/g, "your area"),
      answer: faq.answer.replace(/\{place\}/g, "your area"),
    })),
  ];
  const serviceSchema = {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${absoluteUrl(path)}#service`,
    name: service.name,
    serviceType: service.name,
    description: service.summary,
    url: absoluteUrl(path),
    provider: { "@type": "Organization", name: SITE.name, url: absoluteUrl("/") },
    areaServed: MARKET_LIST.map((m) => ({ "@type": "Country", name: m.name })),
  };

  return (
    <>
      <JsonLd data={[serviceSchema, faqSchema(path, faqs), breadcrumbSchema(crumbs)]} />
      <GuideHero crumbs={crumbs} eyebrow="Service" title={service.name} intro={service.summary}>
        <Link href={`/#quote`} className="btn-primary">
          Get 3 quotes
        </Link>
      </GuideHero>

      <section className="container-page section-pad">
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="section-title mt-2">What a {service.keyword} involves</h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">{content.explainer}</p>
            <h3 className="mt-6 font-bold text-white">Common uses</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-300">
              {service.useCases.map((item) => (
                <li key={item} className="flex gap-2.5">
                  <span className="text-brand-300">→</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <figure className="card overflow-hidden">
            <figcaption className="panel-head">
              <span>Site view</span>
              <span className="text-slate-500">Illustration</span>
            </figcaption>
            <ServiceArt slug={service.slug} className="min-h-[14rem] w-full" />
            <div className="p-5">
              <p className="readout-label">Handover pack</p>
              <ul className="mt-2 space-y-2 text-sm text-slate-300">
                {service.deliverables.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <span className="text-brand-300">✓</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </figure>
        </div>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">Rate card</p>
        <h2 className="section-title mt-2">{service.shortName} prices by country</h2>
        <div className="card mt-6 overflow-x-auto">
          <table className="w-full min-w-[30rem] text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/50 font-mono text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3 font-semibold">Country</th>
                <th className="px-5 py-3 font-semibold">Typical price</th>
                <th className="px-5 py-3 font-semibold">Regulator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {MARKET_LIST.map((m) => (
                <tr key={m.code}>
                  <td className="px-5 py-3">
                    <Link href={`/${m.code}/${service.slug}`} className="prose-link">
                      {m.flag} {service.shortName} in {m.nameInSentence}
                    </Link>
                  </td>
                  <td className="readout whitespace-nowrap px-5 py-3 font-semibold normal-case text-white">
                    {formatPriceRange(service.slug, m.code)}
                  </td>
                  <td className="px-5 py-3 text-slate-400">{m.regulatorShort}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 className="mt-6 font-bold text-white">What moves the price</h3>
        <ul className="mt-3 grid gap-2 text-sm text-slate-300 sm:grid-cols-2">
          {content.priceFactors.map((item) => (
            <li key={item} className="flex gap-2.5">
              <span className="text-brand-300">→</span>
              {item}
            </li>
          ))}
        </ul>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">By city</p>
        <h2 className="section-title mt-2">{service.shortName} near you</h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {MARKET_LIST.map((m) => (
            <div key={m.code}>
              <h3 className="font-bold text-white">
                {m.flag} {m.name}
              </h3>
              <ul className="mt-2 text-sm sm:space-y-1.5">
                {allPlaces(m).filter((c) => hasServicePage(c, service.slug)).map((c) => (
                  <li key={c.slug}>
                    <Link href={`/${m.code}/${c.slug}/${service.slug}`} className="prose-link tap">
                      {service.shortName} in {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">FAQ</p>
        <h2 className="section-title mt-2">{service.shortName} questions</h2>
        <FaqList faqs={faqs} />
        <h2 className="mt-10 text-xl font-bold text-white">Other drone services</h2>
        <ul className="mt-3 text-sm sm:space-y-2">
          {SERVICE_LIST.filter((s) => s.slug !== service.slug).map((s) => (
            <li key={s.slug}>
              <Link href={`/services/${s.slug}`} className="prose-link tap">
                {s.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
