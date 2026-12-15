import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import FaqList from "@/components/FaqList";
import JsonLd from "@/components/JsonLd";
import QuoteLink from "@/components/QuoteLink";
import { PriceTable, ShareLink, StickyPostBar, TrustStrip } from "@/components/home/HomeBits";
import { HomeCountryProvider } from "@/components/home/HomeCountry";
import HomeHero from "@/components/home/HomeHero";
import { HOME_FAQ, HOME_PHOTOS, HOME_SERVICES, HOME_STEPS } from "@/config/home";
import { MARKET_LIST } from "@/config/markets";
import { SERVICE_LIST } from "@/config/services";
import { SITE, absoluteUrl } from "@/config/site";

export const metadata: Metadata = {
  title: { absolute: `${SITE.name} | Licensed, insured drone pilots near you` },
  description:
    "Do you need a drone? Post your brief free and licensed, insured pilots near you send prices for roofs, weddings, sites, land and filming. Pay your pilot directly.",
  alternates: { canonical: "/" },
};

/**
 * The home page, in the order a client's questions come:
 * can you help (hero), with what (services), how (steps), for how much (prices),
 * who flies (pilots), what if I'm unsure (decision, FAQ), then one last call to act.
 */
export default function HomePage() {
  return (
    <HomeCountryProvider>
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
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "@id": `${absoluteUrl("/")}#faq`,
            mainEntity: HOME_FAQ.map((faq) => ({
              "@type": "Question",
              name: faq.question,
              acceptedAnswer: { "@type": "Answer", text: faq.answer },
            })),
          },
        ]}
      />

      <div data-hides-post-bar>
        <HomeHero />
      </div>

      <div className="border-b border-slate-800 bg-slate-950 py-4">
        <div className="container-page">
          <TrustStrip />
        </div>
      </div>

      {/* Services: what a drone can do for him. */}
      <section id="services" className="container-page scroll-mt-24 py-12 sm:py-16">
        <h2 className="section-title">Services</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HOME_SERVICES.map((item) => (
            <li key={item.title} className="card overflow-hidden">
              <div className="relative aspect-[16/10]">
                <Image
                  src={item.photo.src}
                  alt={item.photo.alt}
                  fill
                  sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                  className="object-cover"
                />
              </div>
              <div className="p-4 sm:p-5">
                <h3 className="text-lg font-semibold text-white">
                  <Link href={item.service ? `/services/${item.service}` : "/services"} className="hover:text-brand-300">
                    {item.title}
                  </Link>
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{item.body}</p>
              </div>
            </li>
          ))}
        </ul>
        <Link href="/services" className="prose-link tap mt-4 inline-block text-sm">
          See all {SERVICE_LIST.length} services
        </Link>
      </section>

      {/* How it works: the four steps of the form, in the same order. */}
      <section id="how" className="scroll-mt-24 border-y border-slate-800 bg-slate-900/40">
        <div className="container-page py-12 sm:py-16">
          <h2 className="section-title">How it works</h2>
          <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {HOME_STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4 sm:block sm:p-5">
                <span className="readout flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-brand-400/50 text-sm font-semibold text-brand-300">
                  {index + 1}
                </span>
                <div className="sm:mt-4">
                  <h3 className="text-lg font-semibold text-white">{step.title}</h3>
                  <p className="mt-0.5 text-sm text-slate-300">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-base text-slate-200">
            Prices arrive side by side. You choose, and pay the pilot directly.
          </p>
          <div data-hides-post-bar className="mt-5">
            <QuoteLink className="btn-primary w-full sm:w-auto">Post your brief free</QuoteLink>
          </div>
        </div>
      </section>

      {/* Prices: real price guides for his country. */}
      <section id="prices" className="container-page scroll-mt-24 py-12 sm:py-16">
        <div className="max-w-2xl">
          <h2 className="section-title">Prices</h2>
          <PriceTable />
        </div>
      </section>

      {/* Pilots: why licensed matters, and how pilots are checked. */}
      <section id="pilots" className="scroll-mt-24 border-y border-slate-800 bg-slate-900/40">
        <div className="container-page grid gap-8 py-12 sm:py-16 lg:grid-cols-2 lg:items-center lg:gap-12">
          <div className="relative aspect-[16/10] overflow-hidden rounded-2xl border border-slate-800 lg:order-2 lg:aspect-[4/3]">
            <Image
              src={HOME_PHOTOS.estate.src}
              alt={HOME_PHOTOS.estate.alt}
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
          <div>
            <h2 className="section-title">Why licensed</h2>
            <p className="mt-4 text-lg leading-relaxed text-slate-200">
              Anyone can buy a drone. Flying one for paid work, legally, insured, with permission
              and a plan for the weather, is a different thing. That&apos;s who you&apos;re choosing
              from here.
            </p>
            <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950/60 p-4 sm:p-5">
              <h3 className="font-semibold text-white">How pilots are checked</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Every pilot gives their licence details and confirms their insurance when they
                join. <span className="font-semibold text-emerald-300">Pro Verified</span> pilots
                have also had their licence and insurance certificate checked by our team. For any
                other pilot, ask to see both before the flight.
              </p>
            </div>
            <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
              <Link href="/pilots" className="btn-secondary">
                Open the pilot roster
              </Link>
            </div>
            <h3 className="mt-8 text-sm font-semibold text-slate-300">Pilots by country</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {MARKET_LIST.map((market) => (
                <li key={market.code}>
                  <Link
                    href={`/${market.code}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-sm text-slate-300 hover:border-brand-500/60 hover:text-white"
                  >
                    <span aria-hidden="true">{market.flag}</span> {market.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* The decision he is carrying, said once. */}
      <section className="container-page py-12 sm:py-16">
        <p className="mx-auto max-w-3xl text-xl leading-relaxed text-slate-200 sm:text-2xl sm:leading-relaxed">
          Usually the hard part isn&apos;t wanting the view. It&apos;s who to trust, what it should
          cost, and where to start. Say it once here and pilots near you reply with prices side by
          side, so the choice is a calm one.
        </p>
      </section>

      <section id="faq" className="container-page scroll-mt-24 pb-12 sm:pb-16">
        <div className="max-w-3xl">
          <h2 className="section-title">FAQ</h2>
          <FaqList faqs={HOME_FAQ} />
        </div>
      </section>

      {/* Final call to act, on the last photo. */}
      <section data-hides-post-bar className="relative isolate overflow-hidden border-t border-slate-800">
        <Image src={HOME_PHOTOS.village.src} alt="" fill sizes="100vw" className="-z-20 object-cover" />
        <div className="absolute inset-0 -z-10 bg-slate-950/75" aria-hidden="true" />
        <div className="container-page py-16 text-center sm:py-24">
          <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Do you need a drone?
            <span className="mt-1 block text-brand-300">Need a view from the sky?</span>
          </h2>
          <QuoteLink className="btn-primary mt-8 w-full max-w-sm !min-h-[56px] !text-base">
            Post your brief free
          </QuoteLink>
          <div className="mt-6">
            <ShareLink />
          </div>
        </div>
      </section>

      <StickyPostBar />
    </HomeCountryProvider>
  );
}
