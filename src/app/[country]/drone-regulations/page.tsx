import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import FaqList from "@/components/FaqList";
import GuideHero from "@/components/GuideHero";
import JsonLd from "@/components/JsonLd";
import { MARKET_CODES, getMarket, type Market } from "@/config/markets";
import { COUNTRY_RULES, REGULATIONS_REVIEWED } from "@/config/regulations";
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
  return `Drone Laws in ${market.nameInSentence} for Commercial Work (${REGULATIONS_REVIEWED.split(" ")[1]})`;
}

function description(market: Market) {
  return `Plain-English guide to commercial drone rules in ${market.nameInSentence}: ${market.regulatorShort} licences, registration, height limits, insurance and what to check before you hire a pilot.`;
}

export function generateMetadata({ params }: PageProps): Metadata {
  const market = getMarket(params.country);
  if (!market) return {};
  const path = regulationsPath(market);
  return {
    title: { absolute: title(market) },
    description: description(market),
    alternates: { canonical: path },
    openGraph: { title: title(market), description: description(market), url: path, type: "article", images: DEFAULT_OG_IMAGES },
  };
}

function buildFaqs(market: Market): Faq[] {
  const rules = COUNTRY_RULES[market.code];
  const faqs: Faq[] = [
    {
      question: `Do you need a licence to fly a drone commercially in ${market.nameInSentence}?`,
      answer: `${rules.commercial} Recognised levels are: ${market.certificationLevels.join(", ")}.`,
    },
    {
      question: `Do drones need to be registered in ${market.nameInSentence}?`,
      answer: rules.registration,
    },
  ];
  if (rules.maxHeight) {
    faqs.push({
      question: `How high can a drone fly in ${market.nameInSentence}?`,
      answer: `The usual limit is ${rules.maxHeight}. Flying higher needs special permission from the ${rules.authority}.`,
    });
  }
  faqs.push(
    {
      question: `Do commercial drone pilots need insurance in ${market.nameInSentence}?`,
      answer: `${rules.insurance} Ask your pilot for a current certificate before the flight.`,
    },
    {
      question: "Who is responsible for the paperwork, the client or the pilot?",
      answer:
        "The pilot and their operator are responsible for licences, registration, insurance and airspace permission. As the client, you should ask to see them and keep a copy with your job records.",
    },
  );
  return faqs;
}

export default function RegulationsPage({ params }: PageProps) {
  const market = getMarket(params.country);
  if (!market) notFound();
  const rules = COUNTRY_RULES[market.code];
  const path = regulationsPath(market);
  const crumbs: Crumb[] = [
    { name: "Home", path: "/" },
    { name: market.name, path: `/${market.code}` },
    { name: "Drone laws", path },
  ];
  const faqs = buildFaqs(market);
  const facts = [
    { label: "Regulator", value: rules.authority },
    { label: "Commercial licence", value: market.regulator },
    ...(rules.maxHeight ? [{ label: "Height limit", value: rules.maxHeight }] : []),
    { label: "Insurance", value: market.insurance },
  ];

  return (
    <>
      <JsonLd data={[faqSchema(path, faqs), breadcrumbSchema(crumbs)]} />
      <GuideHero
        crumbs={crumbs}
        eyebrow={`${market.flag} Pre-flight checklist`}
        title={`Drone laws in ${market.nameInSentence} for commercial work`}
        intro={`What the rules say about flying a drone for money in ${market.nameInSentence}, and what to check before you hire a pilot. Written for clients and pilots, in plain words.`}
      >
        <Link href={`/${market.code}#quote`} className="btn-primary">
          Get 3 quotes from licensed pilots
        </Link>
        <Link href={`/join?country=${market.code}`} className="btn-secondary">
          I am a pilot
        </Link>
      </GuideHero>

      <section className="container-page section-pad">
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {facts.map((fact) => (
            <div key={fact.label} className="card p-4">
              <dt className="readout-label">{fact.label}</dt>
              <dd className="mt-1 text-sm font-semibold text-white">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">The rules</p>
        <h2 className="section-title mt-2">Commercial drone rules in {market.nameInSentence}</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <div className="card p-5">
            <h3 className="font-bold text-white">Licences</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{rules.commercial}</p>
          </div>
          <div className="card p-5">
            <h3 className="font-bold text-white">Registration</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{rules.registration}</p>
          </div>
          <div className="card p-5">
            <h3 className="font-bold text-white">Insurance</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{rules.insurance}</p>
          </div>
        </div>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">Before you book</p>
        <h2 className="section-title mt-2">What to ask a drone pilot in {market.nameInSentence}</h2>
        <ul className="mt-6 grid gap-3 md:grid-cols-2">
          {market.compliance.map((item) => (
            <li key={item} className="card flex gap-3 p-4 text-sm text-slate-200">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-emerald-500/50 bg-emerald-500/10 text-xs text-emerald-300">
                ✓
              </span>
              {item}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-slate-400">
          Pilots on {SITE.name} give their {market.licenseLabel} when they join, and every quote
          comes straight from the pilot so you can ask for their documents directly.
        </p>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">FAQ</p>
        <h2 className="section-title mt-2">Drone law questions for {market.nameInSentence}</h2>
        <FaqList faqs={faqs} />
        <p className="mt-6 text-xs text-slate-500">
          Last reviewed {REGULATIONS_REVIEWED}. Rules change, so always check the latest guidance
          from the{" "}
          <a href={rules.authorityUrl} className="prose-link" rel="noopener" target="_blank">
            {rules.authority}
          </a>
          . This page is a summary, not legal advice.
        </p>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">Explore</p>
        <ul className="mt-4 grid gap-x-6 text-sm sm:grid-cols-2 sm:gap-y-2 lg:grid-cols-3">
          <li>
            <Link href={`/${market.code}`} className="prose-link tap">
              Find drone pilots in {market.nameInSentence}
            </Link>
          </li>
          <li>
            <Link href={pricesPath(market)} className="prose-link tap">
              Drone service prices in {market.nameInSentence}
            </Link>
          </li>
          <li>
            <Link href={pilotJobsPath(market)} className="prose-link tap">
              Drone pilot jobs in {market.nameInSentence}
            </Link>
          </li>
        </ul>
      </section>
    </>
  );
}
