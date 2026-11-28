import type { Metadata } from "next";
import Link from "next/link";
import FoundingBanner from "@/components/FoundingBanner";
import HomeExperience from "@/components/HomeExperience";
import JsonLd from "@/components/JsonLd";
import { MARKET_LIST, totalCityCount } from "@/config/markets";
import { SERVICE_LIST } from "@/config/services";
import { SITE, absoluteUrl } from "@/config/site";

export const metadata: Metadata = {
  title: { absolute: `${SITE.name} | ${SITE.tagline}` },
  description: SITE.description,
  alternates: { canonical: "/" },
};

const HOW_IT_WORKS = [
  {
    title: "Post one brief",
    body: "Tell us the service, the site location and how soon you need it. It takes about a minute.",
  },
  {
    title: "We match local pilots",
    body: "Your brief goes to licensed, insured pilots whose travel radius covers your site.",
  },
  {
    title: "Compare quotes, pay direct",
    body: "Pilots reply to you directly. Pick the best quote and pay the pilot. We take 0% commission.",
  },
];

export default function HomePage() {
  const cityCount = totalCityCount();

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Organization",
          name: SITE.name,
          url: absoluteUrl("/"),
          description: SITE.description,
          areaServed: MARKET_LIST.map((m) => ({ "@type": "Country", name: m.name })),
        }}
      />

      <HomeExperience />

      <section className="container-page py-10">
        <FoundingBanner />
      </section>

      <section className="container-page py-10">
        <p className="eyebrow">How it works</p>
        <h2 className="section-title mt-2">From brief to booked pilot in three steps</h2>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">
          {HOW_IT_WORKS.map((item, index) => (
            <li key={item.title} className="card p-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-500/15 text-sm font-bold text-brand-300">
                {index + 1}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-white">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="container-page py-10">
        <p className="eyebrow">Services</p>
        <h2 className="section-title mt-2">Commercial drone services you can book</h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICE_LIST.map((service) => (
            <article key={service.slug} className="card flex flex-col p-6">
              <span className="text-3xl" aria-hidden="true">
                {service.icon}
              </span>
              <h3 className="mt-3 text-lg font-semibold text-white">{service.name}</h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-400">{service.summary}</p>
              <p className="mt-4 text-xs text-slate-500">{service.typicalTurnaround}</p>
              <Link href={`/uk/london/${service.slug}`} className="prose-link mt-3 text-sm">
                {service.shortName} pricing guide
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="container-page py-10" id="countries">
        <p className="eyebrow">Country directory</p>
        <h2 className="section-title mt-2">
          Licensed drone pilots in {MARKET_LIST.length} countries and {cityCount} cities
        </h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {MARKET_LIST.map((market) => (
            <article key={market.code} className="card flex flex-col p-5">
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
            </article>
          ))}
        </div>
      </section>

      <section className="container-page pb-16 pt-6">
        <div className="card flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="text-xl font-bold text-white">Prefer to pick a pilot yourself?</h2>
            <p className="mt-1 text-sm text-slate-400">
              Browse the public directory by country, service and licence tier.
            </p>
          </div>
          <Link href="/pilots" className="btn-secondary shrink-0">
            Browse the pilot directory
          </Link>
        </div>
      </section>
    </>
  );
}
