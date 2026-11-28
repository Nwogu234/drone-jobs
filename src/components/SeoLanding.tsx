import Link from "next/link";
import FoundingBanner from "@/components/FoundingBanner";
import JsonLd from "@/components/JsonLd";
import QuoteWizard from "@/components/QuoteWizard";
import { getNearbyCities, type City, type Market } from "@/config/markets";
import { SERVICE_LIST, formatPriceRange, type Service } from "@/config/services";
import {
  buildFaqs,
  buildJsonLd,
  landingDescription,
  landingHeading,
  placeName,
} from "@/lib/seo";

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
  const nearby = city ? getNearbyCities(market, city, 6) : [];
  const priceServices = service ? [service] : SERVICE_LIST;

  return (
    <>
      <JsonLd data={jsonLd} />

      <section className="relative overflow-hidden border-b border-slate-800">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(6,182,212,0.16),transparent_55%)]"
          aria-hidden="true"
        />
        <div className="container-page relative grid gap-10 py-10 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:py-16">
          <div>
            <nav aria-label="Breadcrumb" className="text-xs text-slate-400">
              <ol className="flex flex-wrap items-center gap-1.5">
                <li>
                  <Link href="/" className="hover:text-brand-300">
                    Home
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li>
                  {city ? (
                    <Link href={`/${market.code}`} className="hover:text-brand-300">
                      {market.name}
                    </Link>
                  ) : (
                    <span className="text-slate-200">{market.name}</span>
                  )}
                </li>
                {city && (
                  <>
                    <li aria-hidden="true">/</li>
                    <li>
                      {service ? (
                        <Link href={`/${market.code}/${city.slug}`} className="hover:text-brand-300">
                          {city.name}
                        </Link>
                      ) : (
                        <span className="text-slate-200">{city.name}</span>
                      )}
                    </li>
                  </>
                )}
                {city && service && (
                  <>
                    <li aria-hidden="true">/</li>
                    <li className="text-slate-200">{service.shortName}</li>
                  </>
                )}
              </ol>
            </nav>

            <p className="eyebrow mt-5">
              {market.flag} {market.regulator}
            </p>
            <h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.6rem]">
              {landingHeading(context)}
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300">
              {service
                ? `${service.summary} Get 3 quotes from licensed, insured pilots covering ${place} in about 30 minutes.`
                : landingDescription(context)}
            </p>

            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              <li className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {service ? "Typical price" : "Roof inspection from"}
                </p>
                <p className="mt-1 text-lg font-bold text-white">
                  {service
                    ? formatPriceRange(service.slug, market.code)
                    : formatPriceRange("roof-inspection", market.code).split(" to ")[0]}
                </p>
              </li>
              <li className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Insurance standard
                </p>
                <p className="mt-1 text-sm font-semibold text-white">{market.insurance}</p>
              </li>
            </ul>

            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-400">
              <li>✓ Free for clients</li>
              <li>✓ 0% commission</li>
              <li>✓ Pay your pilot directly</li>
            </ul>
          </div>

          <div>
            <QuoteWizard
              country={market.code}
              initialService={service?.slug}
              initialLocation={city?.name}
              heading={
                service && city
                  ? `Get 3 ${service.shortName.toLowerCase()} quotes in ${city.name}`
                  : `Get 3 drone quotes in ${city ? city.name : market.name}`
              }
            />
          </div>
        </div>
      </section>

      {service && (
        <section className="container-page py-10">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="card p-6">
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
            <div className="card p-6">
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
        </section>
      )}

      <section className="container-page py-10">
        <p className="eyebrow">Price guide</p>
        <h2 className="section-title mt-2">
          {service ? `${service.shortName} prices` : "Drone service prices"} in {place} (
          {market.currency.trim()})
        </h2>
        <div className="card mt-6 overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Service</th>
                <th className="px-5 py-3 font-semibold">Typical price</th>
                <th className="px-5 py-3 font-semibold">Turnaround</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {priceServices.map((s) => (
                <tr key={s.slug}>
                  <td className="px-5 py-3.5">
                    {city && !service ? (
                      <Link href={`/${market.code}/${city.slug}/${s.slug}`} className="prose-link">
                        {s.name}
                      </Link>
                    ) : (
                      <span className="text-slate-100">{s.name}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-white">
                    {formatPriceRange(s.slug, market.code)}
                  </td>
                  <td className="px-5 py-3.5 text-slate-400">{s.typicalTurnaround}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Guide prices for a single site in {market.nameInSentence}, excluding any local taxes.
          Large sites, complex airspace and rush jobs cost more. Your quotes will be exact.
        </p>
      </section>

      <section className="container-page py-10">
        <p className="eyebrow">Compliance checklist</p>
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

      <section className="container-page py-10">
        <p className="eyebrow">FAQ</p>
        <h2 className="section-title mt-2">
          {service ? service.shortName : "Drone pilot"} questions for {place}
        </h2>
        <div className="mt-6 space-y-3">
          {faqs.map((faq) => (
            <details key={faq.question} className="card group p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-white">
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

      <section className="container-page py-10">
        <p className="eyebrow">Explore</p>
        <div className="mt-4 grid gap-8 md:grid-cols-2">
          {!city && (
            <div className="md:col-span-2">
              <h2 className="text-xl font-bold text-white">Drone pilots by city in {market.name}</h2>
              <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {market.cities.map((c) => (
                  <li key={c.slug} className="card p-4">
                    <Link
                      href={`/${market.code}/${c.slug}`}
                      className="font-semibold text-white hover:text-brand-300"
                    >
                      Drone pilots in {c.name}
                    </Link>
                    <ul className="mt-2 space-y-1 text-sm">
                      {SERVICE_LIST.map((s) => (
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

          {city && (
            <div>
              <h2 className="text-xl font-bold text-white">
                {service ? `Other drone services in ${city.name}` : `Drone services in ${city.name}`}
              </h2>
              <ul className="mt-4 space-y-2 text-sm">
                {SERVICE_LIST.filter((s) => s.slug !== service?.slug).map((s) => (
                  <li key={s.slug}>
                    <Link href={`/${market.code}/${city.slug}/${s.slug}`} className="prose-link">
                      {s.name} in {city.name}
                    </Link>
                  </li>
                ))}
                {service && (
                  <li>
                    <Link href={`/${market.code}/${city.slug}`} className="prose-link">
                      All drone pilots in {city.name}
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
              <ul className="mt-4 space-y-2 text-sm">
                {nearby.map((c) => (
                  <li key={c.slug}>
                    <Link
                      href={
                        service
                          ? `/${market.code}/${c.slug}/${service.slug}`
                          : `/${market.code}/${c.slug}`
                      }
                      className="prose-link"
                    >
                      {service ? `${service.shortName} in ${c.name}` : `Drone pilots in ${c.name}`}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href={`/${market.code}`} className="prose-link">
                    All cities in {market.name}
                  </Link>
                </li>
              </ul>
            </div>
          )}
        </div>
        <p className="mt-8 text-sm text-slate-400">
          Prefer to browse?{" "}
          <Link
            href={`/pilots?country=${market.code}${service ? `&service=${service.slug}` : ""}`}
            className="prose-link"
          >
            See {service ? `${service.shortName.toLowerCase()} ` : ""}pilots listed in {market.name}
          </Link>
          .
        </p>
      </section>

      <section className="container-page pb-16 pt-4">
        <FoundingBanner countryName={market.name} />
      </section>
    </>
  );
}
