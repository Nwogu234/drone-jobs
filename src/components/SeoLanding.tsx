import Link from "next/link";
import DispatchConsole from "@/components/DispatchConsole";
import FoundingBanner from "@/components/FoundingBanner";
import HeroBackdrop from "@/components/HeroBackdrop";
import ServiceArt from "@/components/ServiceArt";
import Breadcrumbs from "@/components/Breadcrumbs";
import JsonLd from "@/components/JsonLd";
import QuoteWizard from "@/components/QuoteWizard";
import { TOWNS } from "@/config/towns";
import { allPlaces, getNearbyCities, type City, type Market, SALES_TAX } from "@/config/markets";
import { CORE_SERVICE_LIST, SERVICE_LIST, formatPriceRange, type Service } from "@/config/services";
import { SERVICE_CONTENT } from "@/config/service-content";
import {
  buildFaqs,
  buildJsonLd,
  landingDescription,
  hasServicePage,
  landingCrumbs,
  serviceHref,
  landingHeading,
  placeName,
} from "@/lib/seo";
import { countryGuideLinks } from "@/lib/country-guides";

interface SeoLandingProps {
  market: Market;
  city?: City;
  service?: Service;
}

export default function SeoLanding({ market, city, service }: SeoLandingProps) {
  const context = { market, city, service };
  const place = placeName(context);
  const faqs = buildFaqs(context);
  const jsonLd = buildJsonLd(context, faqs);
  const crumbs = landingCrumbs(context);
  const nearby = city
    ? getNearbyCities(market, city, 12)
        .filter((c) => !service || hasServicePage(c, service.slug))
        .slice(0, 6)
    : [];
  const priceServices = service ? [service] : SERVICE_LIST;
  // Phone headline: fewer words, same facts.
  const phoneHeading = service
    ? `${service.shortName} in ${city ? city.name : market.nameInSentence}`
    : `Drone pilots in ${city ? city.name : market.nameInSentence}`;

  return (
    <>
      <JsonLd data={jsonLd} />

      <section className="relative overflow-hidden border-b border-slate-800">
        <HeroBackdrop />
        <div className="container-page relative grid gap-6 pb-8 pt-6 lg:grid-cols-[1.05fr_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-0 lg:py-16">
          {/* First screen on a phone: headline, one line, one button. */}
          <div className="lg:col-start-1 lg:row-start-1">
            <Breadcrumbs crumbs={crumbs} className="hidden sm:block" />

            <p className="eyebrow mt-5 hidden sm:block">
              {market.flag} {market.regulator}
            </p>
            <h1 className="text-balance text-[2.125rem] font-extrabold leading-[1.1] tracking-tight text-white sm:mt-3 sm:text-4xl lg:text-[2.6rem]">
              <span className="sm:hidden">{phoneHeading}</span>
              <span className="hidden sm:inline">{landingHeading(context)}</span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-300 sm:hidden">
              Up to 3 quotes from {market.regulatorShort} licensed, insured pilots. Free to request.
            </p>
            <p className="mt-4 hidden max-w-xl text-base leading-relaxed text-slate-300 sm:block">
              {service
                ? `${service.summary} Get up to 3 quotes from licensed, insured pilots covering ${place}, often within 30 minutes.`
                : landingDescription(context)}
            </p>
            <a href="#quote" data-primary-cta className="btn-primary mt-5 w-full !min-h-[56px] lg:hidden">
              Get my quotes
            </a>
          </div>

          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <QuoteWizard
              country={market.code}
              initialService={service?.slug}
              initialLocation={city?.name}
              heading={
                service
                  ? `Get up to 3 ${service.shortName.toLowerCase()} quotes in ${city ? city.name : market.nameInSentence}`
                  : `Get up to 3 drone quotes in ${city ? city.name : market.nameInSentence}`
              }
            />
          </div>

          <div className="lg:col-start-1 lg:row-start-2">
            <div className="lg:mt-6">
              <DispatchConsole
                market={market}
                location={city?.name}
                readouts={[
                  { label: "Regulator", value: market.regulator },
                  { label: "Insurance", value: market.insurance },
                  service
                    ? { label: "Typical price", value: formatPriceRange(service.slug, market.code) }
                    : {
                        label: "Roof inspection from",
                        value: formatPriceRange("roof-inspection", market.code).split(" to ")[0],
                      },
                ]}
              />
            </div>

            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-400">
              <li>✓ Free for clients</li>
              <li>✓ 0% commission</li>
              <li>✓ Pay your pilot directly</li>
            </ul>

            <Breadcrumbs crumbs={crumbs} variant="phone" className="mt-4 sm:hidden" />
          </div>
        </div>
      </section>

      {service && (
        <section className="container-page section-pad">
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-[0.8fr_1fr_1fr]">
            <figure className="card hidden overflow-hidden lg:flex lg:flex-col">
              <figcaption className="panel-head">
                <span>Site view</span>
                <span className="text-slate-500">Illustration</span>
              </figcaption>
              <ServiceArt slug={service.slug} className="min-h-[14rem] w-full flex-1" />
            </figure>
            <div className="card overflow-hidden">
              <p className="panel-head">
                <span>Handover pack</span>
              </p>
              <div className="p-6">
              <h2 className="text-xl font-bold text-white">What you receive</h2>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
                {service.deliverables.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <span className="text-brand-300">✓</span>
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-slate-500">{service.typicalTurnaround}.</p>
              </div>
            </div>
            <div className="card overflow-hidden">
              <p className="panel-head">
                <span>Typical jobs</span>
              </p>
              <div className="p-6">
              <h2 className="text-xl font-bold text-white">
                Common uses{city ? ` in ${city.name}` : ""}
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
                {service.useCases.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <span className="text-brand-300">→</span>
                    {item}
                  </li>
                ))}
              </ul>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="container-page section-pad">
        <p className="eyebrow">Rate card</p>
        <h2 className="section-title mt-2">
          {service ? `${service.shortName} prices` : "Drone service prices"} in {place} (
          {market.currency.trim()})
        </h2>
        <ul className="mt-5 space-y-3 sm:hidden">
          {priceServices.map((s) => (
            <li key={s.slug} className="card p-4">
              <p className="flex items-center gap-3 text-sm text-slate-300">
                <ServiceArt slug={s.slug} className="h-9 w-12 shrink-0 rounded-md" />
                {s.shortName}
              </p>
              <p className="mt-1 text-xl font-bold text-white">
                {formatPriceRange(s.slug, market.code)}
              </p>
              <p className="mt-1 text-sm text-slate-400">{s.typicalTurnaround}</p>
              {!service && (
                <Link
                  href={serviceHref(market, city, s.slug)}
                  className="mt-1 flex min-h-[44px] items-center text-sm font-medium text-brand-300"
                >
                  {s.shortName} in {place} →
                </Link>
              )}
            </li>
          ))}
        </ul>
        <div className="card mt-6 hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/50 font-mono text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3 font-semibold">Service</th>
                <th className="px-5 py-3 font-semibold">Typical price</th>
                <th className="px-5 py-3 font-semibold">Turnaround</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {priceServices.map((s) => (
                <tr key={s.slug}>
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-3">
                    <ServiceArt slug={s.slug} className="h-8 w-11 shrink-0 rounded-md" />
                    {!service ? (
                      <Link
                        href={serviceHref(market, city, s.slug)}
                        className="prose-link"
                      >
                        {s.name}
                      </Link>
                    ) : (
                      <span className="text-slate-100">{s.name}</span>
                    )}
                    </span>
                  </td>
                  <td className="readout whitespace-nowrap px-5 py-3.5 font-semibold normal-case text-white">
                    {formatPriceRange(s.slug, market.code)}
                  </td>
                  <td className="px-5 py-3.5 text-slate-400">{s.typicalTurnaround}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Guide prices for a single site in {market.nameInSentence}, excluding {SALES_TAX[market.code]}.
          Large sites, complex airspace and rush jobs cost more. Your quotes will be exact.
        </p>
        {service && (
          <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <h2 className="text-xl font-bold text-white">
                How {service.keyword} works{city ? ` in ${city.name}` : ""}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                {SERVICE_CONTENT[service.slug].explainer}
              </p>
            </div>
            <div className="card overflow-hidden">
              <p className="panel-head">
                <span>What moves the price</span>
              </p>
              <ul className="space-y-2.5 p-5 text-sm text-slate-300">
                {SERVICE_CONTENT[service.slug].priceFactors.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <span className="text-brand-300">→</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">Pre-flight checklist</p>
        <h2 className="section-title mt-2">
          What a legal commercial drone flight needs in {market.nameInSentence}
        </h2>
        <p className="mt-3 max-w-3xl text-sm text-slate-400">
          Commercial drone work in {place} falls under {market.regulator}. Before you book, ask
          your pilot to show the following.
        </p>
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
        <div className="mt-5 flex flex-wrap gap-2">
          <span className="text-xs text-slate-500">Recognised certification levels:</span>
          {market.certificationLevels.map((level) => (
            <span key={level} className="badge border-brand-500/40 bg-brand-500/10 text-brand-200">
              {level}
            </span>
          ))}
        </div>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">FAQ</p>
        <h2 className="section-title mt-2">
          {service ? service.shortName : "Drone pilot"} questions for {place}
        </h2>
        <div className="mt-6 space-y-3">
          {faqs.map((faq) => (
            <details key={faq.question} className="card group px-4 py-3 sm:p-5">
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-4 font-semibold text-white">
                {faq.question}
                <span className="text-brand-300 transition group-open:rotate-45" aria-hidden="true">
                  +
                </span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="container-page section-pad">
        <p className="eyebrow">Explore</p>
        <div className="mt-4 grid gap-8 md:grid-cols-2">
          {!city && service && (
            <>
              <div className="md:col-span-2">
                <h2 className="text-xl font-bold text-white">
                  {service.shortName} by city in {market.nameInSentence}
                </h2>
                <ul className="mt-3 grid gap-x-6 text-sm sm:mt-4 sm:grid-cols-2 sm:gap-y-2 lg:grid-cols-3">
                  {allPlaces(market)
                    .filter((c) => hasServicePage(c, service.slug))
                    .map((c) => (
                    <li key={c.slug}>
                      <Link href={`/${market.code}/${c.slug}/${service.slug}`} className="prose-link tap">
                        {service.shortName} in {c.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Other drone services in {market.nameInSentence}</h2>
                <ul className="mt-3 text-sm sm:mt-4 sm:space-y-2">
                  {SERVICE_LIST.filter((s) => s.slug !== service.slug).map((s) => (
                    <li key={s.slug}>
                      <Link href={`/${market.code}/${s.slug}`} className="prose-link tap">
                        {s.name} in {market.nameInSentence}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link href={`/services/${service.slug}`} className="prose-link tap">
                      {service.shortName} in other countries
                    </Link>
                  </li>
                </ul>
              </div>
            </>
          )}

          {!city && !service && (
            <div className="md:col-span-2">
              <h2 className="text-xl font-bold text-white">Drone services across {market.nameInSentence}</h2>
              <ul className="mt-3 grid gap-x-6 text-sm sm:mt-4 sm:grid-cols-2 sm:gap-y-2 lg:grid-cols-3">
                {SERVICE_LIST.map((s) => (
                  <li key={s.slug}>
                    <Link href={`/${market.code}/${s.slug}`} className="prose-link tap">
                      {s.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!city && !service && (
            <div className="md:col-span-2">
              <h2 className="text-xl font-bold text-white">Drone pilots by city in {market.nameInSentence}</h2>
              <div className="mt-4 overflow-hidden rounded-2xl border border-slate-800 sm:hidden">
                {market.cities.map((c) => (
                  <details key={c.slug} className="group border-b border-slate-800 bg-slate-900/70 last:border-b-0">
                    <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 px-4 text-base font-semibold text-white">
                      {c.name}
                      <span className="text-brand-300 transition group-open:rotate-45" aria-hidden="true">
                        +
                      </span>
                    </summary>
                    <ul className="px-4 pb-3">
                      <li>
                        <Link
                          href={`/${market.code}/${c.slug}`}
                          className="flex min-h-[44px] items-center text-sm font-medium text-brand-300"
                        >
                          All drone pilots in {c.name} →
                        </Link>
                      </li>
                      {CORE_SERVICE_LIST.map((s) => (
                        <li key={s.slug}>
                          <Link
                            href={`/${market.code}/${c.slug}/${s.slug}`}
                            className="flex min-h-[44px] items-center text-sm text-slate-300"
                          >
                            {s.shortName}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
              <ul className="mt-4 hidden gap-4 sm:grid sm:grid-cols-2 lg:grid-cols-3">
                {market.cities.map((c) => (
                  <li key={c.slug} className="card p-4">
                    <Link
                      href={`/${market.code}/${c.slug}`}
                      className="font-semibold text-white hover:text-brand-300"
                    >
                      Drone pilots in {c.name}
                    </Link>
                    <p className="readout mt-0.5 text-[11px] text-slate-500">
                      {Math.abs(c.latitude).toFixed(2)}° {c.latitude >= 0 ? "N" : "S"}{" "}
                      {Math.abs(c.longitude).toFixed(2)}° {c.longitude >= 0 ? "E" : "W"}
                    </p>
                    <ul className="mt-2 space-y-1 text-sm">
                      {CORE_SERVICE_LIST.map((s) => (
                        <li key={s.slug}>
                          <Link
                            href={`/${market.code}/${c.slug}/${s.slug}`}
                            className="text-slate-400 hover:text-brand-300"
                          >
                            {s.shortName} in {c.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!city && !service && TOWNS[market.code].length > 0 && (
            <div className="md:col-span-2">
              <h2 className="text-xl font-bold text-white">More towns we cover in {market.nameInSentence}</h2>
              <ul className="mt-3 grid grid-cols-2 gap-x-6 text-sm sm:mt-4 sm:grid-cols-3 sm:gap-y-2 lg:grid-cols-4">
                {TOWNS[market.code].map((c) => (
                  <li key={c.slug}>
                    <Link href={`/${market.code}/${c.slug}`} className="prose-link tap">
                      Drone pilots in {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {city && (
            <div>
              <h2 className="text-xl font-bold text-white">
                {service ? `Other drone services in ${city.name}` : `Drone services in ${city.name}`}
              </h2>
              <ul className="mt-3 text-sm sm:mt-4 sm:space-y-2">
                {SERVICE_LIST.filter((s) => s.slug !== service?.slug).map((s) => (
                  <li key={s.slug}>
                    <Link href={serviceHref(market, city, s.slug)} className="prose-link tap">
                      {hasServicePage(city, s.slug) ? `${s.name} in ${city.name}` : `${s.name} in ${market.nameInSentence}`}
                    </Link>
                  </li>
                ))}
                {service && (
                  <li>
                    <Link href={`/${market.code}/${city.slug}`} className="prose-link tap">
                      All drone pilots in {city.name}
                    </Link>
                  </li>
                )}
                {service && (
                  <li>
                    <Link href={`/${market.code}/${service.slug}`} className="prose-link tap">
                      {service.shortName} across {market.nameInSentence}
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          )}

          {city && nearby.length > 0 && (
            <div>
              <h2 className="text-xl font-bold text-white">
                {service ? `${service.shortName} in nearby cities` : `Drone pilots near ${city.name}`}
              </h2>
              <ul className="mt-3 text-sm sm:mt-4 sm:space-y-2">
                {nearby.map((c) => (
                  <li key={c.slug}>
                    <Link
                      href={
                        service
                          ? `/${market.code}/${c.slug}/${service.slug}`
                          : `/${market.code}/${c.slug}`
                      }
                      className="prose-link tap"
                    >
                      {service ? `${service.shortName} in ${c.name}` : `Drone pilots in ${c.name}`}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href={`/${market.code}`} className="prose-link tap">
                    All cities in {market.nameInSentence}
                  </Link>
                </li>
              </ul>
            </div>
          )}
        </div>
        <div className="mt-8 border-t border-slate-800 pt-6">
          <h2 className="text-xl font-bold text-white">{market.name} guides</h2>
          <ul className="mt-3 grid gap-x-6 text-sm sm:mt-4 sm:grid-cols-2 sm:gap-y-2 lg:grid-cols-4">
            {countryGuideLinks(market, city).map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="prose-link tap">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <Link
          href={`/pilots?country=${market.code}${service ? `&service=${service.slug}` : ""}`}
          className="prose-link tap mt-6 text-sm sm:mt-8 sm:inline-block"
        >
          Browse {service ? `${service.shortName.toLowerCase()} ` : ""}pilots listed in {market.nameInSentence}
        </Link>
      </section>

      <section className="container-page pb-10 pt-4 sm:pb-16">
        <FoundingBanner countryName={market.name} joinHref={`/join?country=${market.code}`} />
      </section>
    </>
  );
}
