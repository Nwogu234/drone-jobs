import type { Metadata } from "next";
import Link from "next/link";
import FoundingBanner from "@/components/FoundingBanner";
import HomeExperience from "@/components/HomeExperience";
import JsonLd from "@/components/JsonLd";
import { TourButton } from "@/components/guide/SiteTour";
import ServiceArt from "@/components/ServiceArt";
import { MARKET_LIST, totalCityCount } from "@/config/markets";
import { CORE_SERVICE_LIST, MORE_SERVICE_LIST, SERVICE_LIST } from "@/config/services";
import { SITE, absoluteUrl } from "@/config/site";

export const metadata: Metadata = {
  title: { absolute: `${SITE.name} | ${SITE.tagline}` },
  description: SITE.description,
  alternates: { canonical: "/" },
};

const HOW_IT_WORKS = [
  {
    title: "Send one brief",
    body: "Service, site and timing. About a minute. It builds your job ticket as you go.",
  },
  {
    title: "We dispatch it",
    body: "It goes to licensed, insured pilots whose range covers your site. If none do, the nearest get it.",
  },
  {
    title: "Pilots quote you direct",
    body: "Compare the quotes, pick one, pay the pilot. We take 0% commission.",
  },
];

export default function HomePage() {
  const cityCount = totalCityCount();

  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            "@id": `${absoluteUrl("/")}#organization`,
            name: SITE.name,
            url: absoluteUrl("/"),
            logo: absoluteUrl("/icon.svg"),
            description: SITE.description,
            areaServed: MARKET_LIST.map((m) => ({ "@type": "Country", name: m.name })),
          },
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "@id": `${absoluteUrl("/")}#website`,
            name: SITE.name,
            url: absoluteUrl("/"),
            publisher: { "@id": `${absoluteUrl("/")}#organization` },
          },
        ]}
      />

      <HomeExperience />

      <section className="container-page section-pad">
        <div data-guide="how">
        <p className="eyebrow">How it works</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <h2 className="section-title">From brief to booked pilot in three steps</h2>
          <TourButton id="home" className="text-slate-400">
            Show me around the page
          </TourButton>
        </div>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">
          {HOW_IT_WORKS.map((item, index) => (
            <li key={item.title} className="card p-6">
              <span className="readout text-sm font-semibold text-brand-300">
                Step {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-white">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.body}</p>
            </li>
          ))}
        </ol>
        </div>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">Services</p>
        <h2 className="section-title mt-2">Commercial drone services you can book</h2>
        <div className="mt-6 grid gap-3 sm:mt-8 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {CORE_SERVICE_LIST.map((service) => (
            <article key={service.slug} className="card flex flex-col overflow-hidden p-4 sm:p-0">
              <ServiceArt
                slug={service.slug}
                className="hidden aspect-[16/9] w-full border-b border-slate-800 sm:block"
              />
              <div className="flex items-center gap-3 sm:block sm:px-6 sm:pt-5">
                <ServiceArt slug={service.slug} className="h-12 w-16 shrink-0 rounded-lg sm:hidden" />
                <h3 className="text-base font-semibold text-white sm:text-lg">
                  <span className="sm:hidden">{service.shortName}</span>
                  <span className="hidden sm:inline">{service.name}</span>
                </h3>
              </div>
              <p className="mt-2 hidden flex-1 px-6 text-sm leading-relaxed text-slate-400 sm:block">
                {service.summary}
              </p>
              <p className="mt-2 text-sm text-slate-400 sm:mt-4 sm:px-6 sm:text-xs sm:text-slate-500">
                {service.typicalTurnaround}
              </p>
              <Link
                href={`/services/${service.slug}`}
                className="prose-link tap text-sm sm:mt-3 sm:block sm:px-6 sm:pb-6"
              >
                {service.shortName} pricing guide
              </Link>
            </article>
          ))}
        </div>
        <div className="card mt-4 p-5 sm:mt-6">
          <h3 className="font-semibold text-white">Plus {MORE_SERVICE_LIST.length} more drone services</h3>
          <ul className="mt-3 flex flex-wrap gap-2 text-sm">
            {MORE_SERVICE_LIST.map((service) => (
              <li key={service.slug}>
                <Link
                  href={`/services/${service.slug}`}
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-700 px-3 text-slate-300 hover:border-brand-500/60 hover:text-white"
                >
                  {service.shortName}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/services" className="prose-link tap mt-3 inline-block text-sm">
            See all {SERVICE_LIST.length} services
          </Link>
        </div>
      </section>

      {/* Pilot recruitment sits after the client's story, so a client reads one flow first. */}
      <section className="container-page section-pad">
        <FoundingBanner />
      </section>

      <section className="container-page section-pad" id="countries">
        <p className="eyebrow">Country directory</p>
        <h2 className="section-title mt-2">
          Licensed drone pilots in {MARKET_LIST.length} countries and {cityCount} cities
        </h2>
        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-800 sm:hidden">
          {MARKET_LIST.map((market) => (
            <details key={market.code} className="group border-b border-slate-800 bg-slate-900/70 last:border-b-0">
              <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 px-4 text-base font-semibold text-white">
                <span>
                  <span aria-hidden="true">{market.flag}</span> {market.name}
                </span>
                <span className="text-brand-300 transition group-open:rotate-45" aria-hidden="true">
                  +
                </span>
              </summary>
              <ul className="grid grid-cols-2 gap-x-3 px-4 pb-3">
                <li className="col-span-2">
                  <Link href={`/${market.code}`} className="flex min-h-[44px] items-center text-sm font-medium text-brand-300">
                    All drone pilots in {market.name} →
                  </Link>
                </li>
                {market.cities.map((city) => (
                  <li key={city.slug}>
                    <Link
                      href={`/${market.code}/${city.slug}`}
                      className="flex min-h-[44px] items-center text-sm text-slate-300"
                    >
                      {city.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
        <div className="mt-8 hidden gap-5 sm:grid sm:grid-cols-2 lg:grid-cols-4">
          {MARKET_LIST.map((market) => (
            <article key={market.code} className="card flex flex-col overflow-hidden">
              <p className="panel-head">
                <span>{market.regulatorShort}</span>
                <span className="text-slate-500">{market.cities.length} cities</span>
              </p>
              <div className="flex flex-1 flex-col p-5">
              <Link href={`/${market.code}`} className="group">
                <span className="text-3xl" aria-hidden="true">
                  {market.flag}
                </span>
                <h3 className="mt-2 text-lg font-semibold text-white group-hover:text-brand-300">
                  {market.name}
                </h3>
              </Link>
              <p className="mt-1 text-xs text-slate-400">{market.regulator}</p>
              <ul className="mt-3 flex flex-1 flex-wrap content-start gap-1.5">
                {market.cities.map((city) => (
                  <li key={city.slug}>
                    <Link
                      href={`/${market.code}/${city.slug}`}
                      className="rounded-md border border-slate-800 bg-slate-950/50 px-2 py-0.5 text-xs text-slate-300 hover:border-brand-500/60 hover:text-white"
                    >
                      {city.name}
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href={`/${market.code}`} className="prose-link mt-4 text-sm">
                Drone pilots in {market.name} →
              </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="container-page pb-10 pt-4 sm:pb-16 sm:pt-6">
        <div className="card flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <p className="readout-label">Pilot roster</p>
            <h2 className="mt-1 text-xl font-bold text-white">Prefer to pick a pilot yourself?</h2>
            <p className="mt-1 text-sm text-slate-400">
              Browse the public directory by country, service and licence tier.
            </p>
          </div>
          <Link href="/pilots" className="btn-secondary shrink-0">
            Open the pilot roster
          </Link>
        </div>
      </section>
    </>
  );
}
