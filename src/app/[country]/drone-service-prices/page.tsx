import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import FaqList from "@/components/FaqList";
import GuideHero from "@/components/GuideHero";
import JsonLd from "@/components/JsonLd";
import ServiceArt from "@/components/ServiceArt";
import { MARKET_CODES, allPlaces, getMarket, type Market, SALES_TAX } from "@/config/markets";
import { SERVICE_CONTENT } from "@/config/service-content";
import { SERVICE_LIST, formatPriceRange } from "@/config/services";
import { SITE, DEFAULT_OG_IMAGES } from "@/config/site";
import { pilotJobsPath, pricesPath, regulationsPath } from "@/lib/country-guides";
import { breadcrumbSchema, faqSchema } from "@/lib/schema";
import type { Crumb, Faq } from "@/lib/seo";

export const dynamicParams = false;

interface PageProps {
  params: { country: string };
}

export function generateStaticParams() {
  return MARKET_CODES.map((country) => ({ country }));
}

function title(market: Market) {
  return `Drone Survey & Inspection Prices in ${market.nameInSentence} (2026 Rate Card)`;
}

function description(market: Market) {
  return `How much drone services cost in ${market.nameInSentence}: roof inspections from ${formatPriceRange("roof-inspection", market.code).split(" to ")[0]}, thermal and solar surveys, construction mapping, aerial photography and LiDAR. Typical prices and what changes them.`;
}

export function generateMetadata({ params }: PageProps): Metadata {
  const market = getMarket(params.country);
  if (!market) return {};
  const path = pricesPath(market);
  return {
    title: { absolute: title(market) },
    description: description(market),
    alternates: { canonical: path },
    openGraph: { title: title(market), description: description(market), url: path, type: "article", images: DEFAULT_OG_IMAGES },
  };
}

function buildFaqs(market: Market): Faq[] {
  const cheapest = SERVICE_LIST.reduce((a, b) => (a.basePriceGBP.from <= b.basePriceGBP.from ? a : b));
  return [
    {
      question: `How much does a drone survey cost in ${market.nameInSentence}?`,
      answer: `Typical single-site prices in ${market.nameInSentence} are: ${SERVICE_LIST.map(
        (s) => `${s.shortName.toLowerCase()} ${formatPriceRange(s.slug, market.code)}`,
      ).join("; ")}.`,
    },
    {
      question: `What is the cheapest drone service in ${market.nameInSentence}?`,
      answer: `${cheapest.shortName} is usually the lowest-cost job, from about ${formatPriceRange(cheapest.slug, market.code).split(" to ")[0]} for a single site.`,
    },
    {
      question: "Why do drone quotes vary so much?",
      answer:
        "Site size, access, airspace permissions, the outputs you need and travel time all change the price. A short photo flight over a house costs far less than a surveyed map of a large site. Comparing three quotes for the same brief is the quickest way to see a fair price.",
    },
    {
      question: "Do these prices include tax?",
      answer: `No. The guide prices exclude ${SALES_TAX[market.code]}. Pilots in ${market.nameInSentence} will say in their quote if they charge it.`,
    },
    {
      question: `Does ${SITE.name} add a fee?`,
      answer: "No. Requesting quotes is free and you pay your chosen pilot directly.",
    },
  ];
}

export default function PricesPage({ params }: PageProps) {
  const market = getMarket(params.country);
  if (!market) notFound();
  const path = pricesPath(market);
  const crumbs: Crumb[] = [
    { name: "Home", path: "/" },
    { name: market.name, path: `/${market.code}` },
    { name: "Prices", path },
  ];
  const faqs = buildFaqs(market);

  return (
    <>
      <JsonLd data={[faqSchema(path, faqs), breadcrumbSchema(crumbs)]} />
      <GuideHero
        crumbs={crumbs}
        eyebrow={`${market.flag} Rate card · ${market.currency.trim()}`}
        title={`How much do drone services cost in ${market.nameInSentence}?`}
        intro={`Typical prices for commercial drone work in ${market.nameInSentence}, what is included, and what makes a quote go up or down. Use it to sense-check the quotes you get.`}
      >
        <Link href={`/${market.code}#quote`} className="btn-primary">
          Get 3 exact quotes
        </Link>
      </GuideHero>

      <section className="container-page section-pad">
        <p className="eyebrow">Rate card</p>
        <h2 className="section-title mt-2">Drone service prices in {market.nameInSentence}</h2>
        <div className="mt-6 space-y-4">
          {SERVICE_LIST.map((s) => (
            <article key={s.slug} className="card overflow-hidden">
              <div className="grid gap-5 p-5 md:grid-cols-[10rem_1fr_1fr]">
                <ServiceArt slug={s.slug} className="hidden h-24 w-full rounded-lg md:block" />
                <div>
                  <h3 className="text-lg font-bold text-white">
                    <Link href={`/${market.code}/${s.slug}`} className="hover:text-brand-300">
                      {s.name}
                    </Link>
                  </h3>
                  <p className="readout mt-1 text-base font-semibold normal-case text-white">
                    {formatPriceRange(s.slug, market.code)}
                  </p>
                  <p className="mt-1 text-sm text-slate-400">{s.typicalTurnaround}</p>
                  <p className="mt-3 text-sm text-slate-300">{s.summary}</p>
                </div>
                <div>
                  <p className="readout-label">What moves the price</p>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
                    {SERVICE_CONTENT[s.slug].priceFactors.map((factor) => (
                      <li key={factor} className="flex gap-2">
                        <span className="text-brand-300">→</span>
                        {factor}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Guide prices for a single site in {market.nameInSentence}, excluding {SALES_TAX[market.code]}. Large
          sites, complex airspace and rush jobs cost more.
        </p>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">By city</p>
        <h2 className="section-title mt-2">Drone prices by city in {market.nameInSentence}</h2>
        <ul className="mt-5 grid gap-x-6 text-sm sm:grid-cols-2 sm:gap-y-2 lg:grid-cols-3">
          {allPlaces(market).map((c) => (
            <li key={c.slug}>
              <Link href={`/${market.code}/${c.slug}`} className="prose-link tap">
                Drone pilot prices in {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">FAQ</p>
        <h2 className="section-title mt-2">Drone price questions for {market.nameInSentence}</h2>
        <FaqList faqs={faqs} />
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">Explore</p>
        <ul className="mt-4 grid gap-x-6 text-sm sm:grid-cols-2 sm:gap-y-2 lg:grid-cols-3">
          <li>
            <Link href={regulationsPath(market)} className="prose-link tap">
              Drone laws in {market.nameInSentence}
            </Link>
          </li>
          <li>
            <Link href={pilotJobsPath(market)} className="prose-link tap">
              Drone pilot jobs in {market.nameInSentence}
            </Link>
          </li>
          <li>
            <Link href="/guides/how-much-does-a-drone-survey-cost" className="prose-link tap">
              How drone survey pricing works
            </Link>
          </li>
        </ul>
      </section>
    </>
  );
}
