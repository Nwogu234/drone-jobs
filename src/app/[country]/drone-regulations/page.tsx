import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import FaqList from "@/components/FaqList";
import GuideHero from "@/components/GuideHero";
import JsonLd from "@/components/JsonLd";
import { MARKET_CODES, getMarket, type Market } from "@/config/markets";
import { COUNTRY_RULES, REGULATIONS_REVIEWED } from "@/config/regulations";
import { COUNTRY_BUSINESS_GUIDE_SLUGS } from "@/config/business-guide-slugs";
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
  return `Drone Laws and How to Get Certified in ${market.nameInSentence} (${REGULATIONS_REVIEWED.split(" ")[1]})`;
}

function description(market: Market) {
  return `Plain-English guide to commercial drone rules in ${market.nameInSentence}: how to get your ${market.regulatorShort} drone certification step by step, registration, height limits, insurance, costs and what to check before you hire a pilot.`;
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
      question: `How do I get a drone certification in ${market.nameInSentence}?`,
      answer: `${rules.certification.steps.map((step, i) => `${i + 1}. ${step.title}.`).join(" ")} ${rules.certification.time}`,
    },
    {
      question: `How much does it cost to get certified in ${market.nameInSentence}?`,
      answer: rules.certification.costs,
    },
    {
      question: `Can I use a drone licence from another country in ${market.nameInSentence}?`,
      answer: rules.foreignPilots.join(" "),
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
    { name: "Drone laws and certification", path },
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
        title={`Drone laws and certification in ${market.nameInSentence}`}
        intro={`What the rules say about flying a drone for money in ${market.nameInSentence}, how to get certified step by step, and what to check before you hire a pilot. Written for clients and pilots, in plain words.`}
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

      <section id="get-certified" className="container-page section-pad">
        <p className="eyebrow eyebrow-amber">For new pilots</p>
        <h2 className="section-title mt-2">How to get certified in {market.nameInSentence}, step by step</h2>
        <p className="mt-3 max-w-3xl text-slate-300">{rules.certification.time}</p>
        <ol className="mt-6 grid gap-3 md:grid-cols-2">
          {rules.certification.steps.map((step, i) => (
            <li key={step.title} className="card flex gap-4 p-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-amber-400/50 bg-amber-400/10 font-mono text-sm font-bold text-amber-300">
                {i + 1}
              </span>
              <div>
                <h3 className="font-bold text-white">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-300">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="card mt-4 p-5">
          <p className="readout-label">What it costs</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-200">{rules.certification.costs}</p>
        </div>
        {rules.certification.trainingPartners && rules.certification.trainingPartners.length > 0 && (
          <div className="mt-4">
            <p className="readout-label">Recommended training</p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {rules.certification.trainingPartners.map((partner) => (
                <li key={partner.url} className="card p-4 text-sm">
                  <a href={partner.url} className="prose-link font-semibold" rel="sponsored noopener" target="_blank">
                    {partner.name}
                  </a>
                  {partner.note && <p className="mt-1 text-slate-400">{partner.note}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={`/join?country=${market.code}`} className="btn-amber">
            Certified? List your drone services free →
          </Link>
          <Link href={`/guides/${COUNTRY_BUSINESS_GUIDE_SLUGS[market.code]}`} className="btn-secondary">
            Start a drone business here
          </Link>
        </div>
      </section>

      <section id="foreign-licence" className="container-page section-pad">
        <p className="eyebrow eyebrow-amber">Licensed in another country?</p>
        <h2 className="section-title mt-2">Using a foreign drone licence in {market.nameInSentence}</h2>
        <div className="card mt-6 max-w-3xl space-y-3 p-5">
          {rules.foreignPilots.map((line) => (
            <p key={line.slice(0, 40)} className="text-sm leading-relaxed text-slate-300">
              {line}
            </p>
          ))}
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
          {rules.otherLinks?.map((link) => (
            <span key={link.url}>
              {", "}
              <a href={link.url} className="prose-link" rel="noopener" target="_blank">
                {link.label}
              </a>
            </span>
          ))}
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
