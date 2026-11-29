import Link from "next/link";
import FaqList from "@/components/FaqList";
import FoundingBanner from "@/components/FoundingBanner";
import GuideHero from "@/components/GuideHero";
import JsonLd from "@/components/JsonLd";
import ServiceArt from "@/components/ServiceArt";
import { allPlaces, getNearbyCities, type City, type Market } from "@/config/markets";
import { FOUNDING_WELCOME_CREDITS } from "@/config/credits";
import { COUNTRY_RULES } from "@/config/regulations";
import { SERVICE_LIST, formatPriceRange } from "@/config/services";
import { SITE } from "@/config/site";
import { pilotJobsPath, pricesPath, regulationsPath } from "@/lib/country-guides";
import { breadcrumbSchema, faqSchema } from "@/lib/schema";
import type { Crumb, Faq } from "@/lib/seo";

export function pilotJobsTitle(market: Market, city?: City): string {
  return city
    ? `Drone Pilot Jobs in ${city.name} | Paid Commercial Drone Work`
    : `Drone Pilot Jobs in ${market.nameInSentence} | Commercial Drone Work Near You`;
}

export function pilotJobsDescription(market: Market, city?: City): string {
  const place = city ? city.name : market.nameInSentence;
  return `Find paid drone pilot jobs in ${place}: roof inspections, thermal and solar surveys, construction mapping, aerial photography and LiDAR. Job briefs sent to your inbox, 0% commission. ${market.regulatorShort} licensed pilots only.`;
}

function buildFaqs(market: Market, place: string): Faq[] {
  const rules = COUNTRY_RULES[market.code];
  return [
    {
      question: `How much do drone pilots get paid in ${place}?`,
      answer: `Clients in ${market.nameInSentence} typically pay ${SERVICE_LIST.map(
        (s) => `${formatPriceRange(s.slug, market.code)} for ${s.shortName.toLowerCase()}`,
      ).join(", ")}. Pilots on ${SITE.name} set their own prices and keep 100% of the fee.`,
    },
    {
      question: `What licence do I need for drone jobs in ${market.nameInSentence}?`,
      answer: `${rules.commercial} ${rules.insurance}`,
    },
    {
      question: "How do I get drone jobs without experience?",
      answer:
        "Start with the jobs that suit your kit and licence, such as aerial photography and simple roof inspections. Build a short portfolio with a few sample flights, list your services and travel radius, and quote quickly when briefs arrive. Clients choose pilots who reply fast with a clear price.",
    },
    {
      question: `How do drone jobs on ${SITE.name} work?`,
      answer:
        `Clients post a brief with the site, the service and the timing. Every brief inside your travel radius is sent to you by email, and seeing it is free. To quote, you spend credits: 4, 6 or 10 depending on the size of the job (bigger jobs cost more). When you quote, you get the client's name, email and phone. You agree the job with them and they pay you directly. Founding Pilots start with ${FOUNDING_WELCOME_CREDITS} free credits.`,
    },
    {
      question: "Is it free to join?",
      answer: `Yes. Listing is free, seeing jobs is free, and Founding Pilots pay no commission for 5 years. Quoting on a job costs credits, and Founding Pilots get ${FOUNDING_WELCOME_CREDITS} free credits to start, enough for about 5 quotes. There are ${SITE.foundingSpotsPerCountry} Founding Pilot spots per country.`,
    },
  ];
}

export default function PilotJobsLanding({ market, city }: { market: Market; city?: City }) {
  const place = city ? city.name : market.nameInSentence;
  const path = pilotJobsPath(market, city);
  const crumbs: Crumb[] = [
    { name: "Home", path: "/" },
    { name: market.name, path: `/${market.code}` },
  ];
  if (city) crumbs.push({ name: city.name, path: `/${market.code}/${city.slug}` });
  crumbs.push({ name: "Drone pilot jobs", path });
  const faqs = buildFaqs(market, place);
  const nearby = city ? getNearbyCities(market, city, 6) : allPlaces(market);

  return (
    <>
      <JsonLd data={[faqSchema(path, faqs), breadcrumbSchema(crumbs)]} />
      <GuideHero
        crumbs={crumbs}
        tone="amber"
        eyebrow={`${market.flag} For ${market.regulatorShort} licensed pilots`}
        title={`Drone pilot jobs in ${city ? city.name : market.nameInSentence}`}
        intro={`Paid commercial drone work in ${place}. Clients post briefs for inspections, surveys and aerial media, and every brief inside your travel radius lands in your inbox. You quote directly and keep 100% of the fee.`}
      >
        <Link href={`/join?country=${market.code}`} className="btn-amber !px-6 !py-3.5 !text-base">
          List my drone services free →
        </Link>
      </GuideHero>

      <section className="container-page section-pad">
        <p className="eyebrow eyebrow-amber">On the desk</p>
        <h2 className="section-title mt-2">The drone jobs clients post in {place}</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICE_LIST.map((s) => (
            <li key={s.slug} className="card overflow-hidden">
              <ServiceArt slug={s.slug} className="h-28 w-full" />
              <div className="p-5">
                <h3 className="font-bold text-white">{s.shortName}</h3>
                <p className="readout-label mt-2">Typical job value</p>
                <p className="readout text-base font-semibold normal-case text-amber-200">
                  {formatPriceRange(s.slug, market.code)}
                </p>
                <p className="mt-2 text-sm text-slate-400">{s.useCases.slice(0, 2).join(". ")}.</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          Typical single-site prices clients pay in {market.nameInSentence}. You set your own rates.
        </p>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow eyebrow-amber">How it works</p>
        <h2 className="section-title mt-2">From brief to paid job</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["List your services", "Tell us your base, travel radius, licence and the jobs you fly. It takes two minutes."],
            ["Get briefs by email", `When a client in ${place} posts a job inside your radius, you get the brief for free. Quote with credits and you get their contact details.`],
            ["Quote and fly", "Reply with your price, agree the job with the client and get paid by them directly."],
          ].map(([heading, body], index) => (
            <li key={heading} className="card p-5">
              <p className="readout text-amber-300">Step {index + 1}</p>
              <h3 className="mt-1 font-bold text-white">{heading}</h3>
              <p className="mt-2 text-sm text-slate-300">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow eyebrow-amber">Requirements</p>
        <h2 className="section-title mt-2">What you need for drone jobs in {market.nameInSentence}</h2>
        <div className="mt-5 flex flex-wrap gap-2">
          {market.certificationLevels.map((level) => (
            <span key={level} className="badge border-amber-400/40 bg-amber-400/10 text-amber-100">
              {level}
            </span>
          ))}
        </div>
        <ul className="mt-5 grid gap-3 md:grid-cols-2">
          {market.compliance.map((item) => (
            <li key={item} className="card flex gap-3 p-4 text-sm text-slate-200">
              <span className="text-amber-300">✓</span>
              {item}
            </li>
          ))}
        </ul>
        <Link href={regulationsPath(market)} className="prose-link tap mt-4 inline-block text-sm">
          Read the full guide to drone laws in {market.nameInSentence}
        </Link>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow eyebrow-amber">FAQ</p>
        <h2 className="section-title mt-2">Drone pilot job questions for {city ? city.name : market.nameInSentence}</h2>
        <FaqList faqs={faqs} />
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow eyebrow-amber">Explore</p>
        <h2 className="text-xl font-bold text-white">
          {city ? `Drone pilot jobs near ${city.name}` : `Drone pilot jobs by city in ${market.nameInSentence}`}
        </h2>
        <ul className="mt-3 grid gap-x-6 text-sm sm:mt-4 sm:grid-cols-2 sm:gap-y-2 lg:grid-cols-3">
          {nearby.map((c) => (
            <li key={c.slug}>
              <Link href={pilotJobsPath(market, c)} className="prose-link tap">
                Drone pilot jobs in {c.name}
              </Link>
            </li>
          ))}
          {city && (
            <li>
              <Link href={pilotJobsPath(market)} className="prose-link tap">
                Drone pilot jobs across {market.nameInSentence}
              </Link>
            </li>
          )}
          <li>
            <Link href={pricesPath(market)} className="prose-link tap">
              Drone service prices in {market.nameInSentence}
            </Link>
          </li>
          <li>
            <Link href="/guides/how-to-become-a-commercial-drone-pilot" className="prose-link tap">
              How to become a commercial drone pilot
            </Link>
          </li>
        </ul>
      </section>

      <section className="container-page pb-10 pt-4 sm:pb-16">
        <FoundingBanner countryName={market.name} joinHref={`/join?country=${market.code}`} />
      </section>
    </>
  );
}
