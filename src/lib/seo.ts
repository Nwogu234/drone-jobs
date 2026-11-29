import type { City, Market } from "@/config/markets";
import { SERVICE_LIST, formatPriceRange, isCoreService, type Service } from "@/config/services";
import { serviceFaqs } from "@/config/service-content";
import { SITE, absoluteUrl } from "@/config/site";
import { withArticle } from "@/lib/brief-text";

export interface Faq {
  question: string;
  answer: string;
}

export interface LandingContext {
  market: Market;
  city?: City;
  service?: Service;
}

/** Towns only get pages for the five core services; dispatch hub cities get all of them. */
export function hasServicePage(city: City, slug: string): boolean {
  return !city.town || isCoreService(slug);
}

/** Link for a service near a place: the city page when it exists, else the country page. */
export function serviceHref(market: Market, city: City | undefined, slug: string): string {
  return city && hasServicePage(city, slug) ? `/${market.code}/${city.slug}/${slug}` : `/${market.code}/${slug}`;
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface Crumb {
  name: string;
  path: string;
}

/** Breadcrumb trail for a landing page, Home first. */
export function landingCrumbs(context: LandingContext): Crumb[] {
  const { market, city, service } = context;
  const crumbs: Crumb[] = [
    { name: "Home", path: "/" },
    { name: market.name, path: `/${market.code}` },
  ];
  if (city) crumbs.push({ name: city.name, path: `/${market.code}/${city.slug}` });
  if (service) crumbs.push({ name: service.shortName, path: landingPath(context) });
  return crumbs;
}

export function landingPath({ market, city, service }: LandingContext): string {
  let path = `/${market.code}`;
  if (city) path += `/${city.slug}`;
  if (service) path += `/${service.slug}`;
  return path;
}

/** "London", or "the United Kingdom" on country pages. */
export function placeName({ market, city }: LandingContext): string {
  return city ? city.name : market.nameInSentence;
}

export function landingTitle(context: LandingContext): string {
  const { market, city, service } = context;
  if (city && service) {
    return `${service.shortName} in ${city.name} | ${market.regulatorShort} Licensed Drone Pilots`;
  }
  if (service) {
    return `${capitalize(service.keyword)} in ${market.nameInSentence} | Compare ${market.regulatorShort} Licensed Pilots`;
  }
  if (city) {
    return `Drone Pilots in ${city.name} | Licensed & Insured, Up to 3 Quotes`;
  }
  return `Commercial Drone Pilots in ${market.nameInSentence} | ${market.regulatorShort} Licensed & Insured`;
}

export function landingDescription(context: LandingContext): string {
  const { market, city, service } = context;
  if (city && service) {
    return `Get up to 3 quotes for ${service.keyword} in ${city.name} from ${market.regulatorShort} licensed, insured pilots. Typical price ${formatPriceRange(service.slug, market.code)}. Free to request, 0% commission.`;
  }
  if (service) {
    return `Compare quotes for ${service.keyword} anywhere in ${market.nameInSentence} from ${market.regulatorShort} licensed, insured pilots in ${market.cities.length} cities. Typical price ${formatPriceRange(service.slug, market.code)}. Free to request.`;
  }
  if (city) {
    return `Hire a licensed, insured drone pilot in ${city.name}, ${market.name}. Roof inspections from ${formatPriceRange("roof-inspection", market.code).split(" to ")[0]}, thermal surveys, construction mapping, aerial media and LiDAR. Get up to 3 quotes, often within 30 minutes.`;
  }
  return `Find ${market.regulator} drone pilots across ${market.nameInSentence}. Compare quotes for roof inspections, thermal and solar surveys, construction monitoring, aerial media and LiDAR in ${market.cities.length} cities.`;
}

export function landingHeading(context: LandingContext): string {
  const { market, city, service } = context;
  if (city && service) return `${service.name} in ${city.name}`;
  if (service) return `${service.name} in ${market.nameInSentence}`;
  if (city) return `Licensed Commercial Drone Pilots in ${city.name}`;
  return `Licensed Commercial Drone Pilots in ${market.nameInSentence}`;
}

export function buildFaqs(context: LandingContext): Faq[] {
  const { market, city, service } = context;
  const place = placeName(context);
  const faqs: Faq[] = [];

  if (service) {
    faqs.push({
      question: `How much does ${withArticle(service.keyword)} cost in ${place}?`,
      answer: `A typical single-site ${service.shortName.toLowerCase()} in ${place} costs ${formatPriceRange(service.slug, market.code)}. The final price depends on the size and height of the site, access, airspace restrictions and the outputs you need. Post a brief to get exact quotes from local pilots.`,
    });
    faqs.push({
      question: `What do I receive after ${withArticle(service.shortName.toLowerCase())}?`,
      answer: `Standard deliverables are: ${service.deliverables.join("; ")}. ${service.typicalTurnaround}.`,
    });
    faqs.push(...serviceFaqs(service.slug, place));
  } else {
    faqs.push({
      question: `How much does it cost to hire a drone pilot in ${place}?`,
      answer: `Typical prices in ${place} are: ${SERVICE_LIST.map(
        (s) => `${s.shortName} ${formatPriceRange(s.slug, market.code)}`,
      ).join("; ")}. Prices vary with site size, access and the outputs you need.`,
    });
  }

  faqs.push({
    question: `What licence does a commercial drone pilot need in ${market.nameInSentence}?`,
    answer: `Commercial drone work in ${market.nameInSentence} is regulated by ${market.regulator}. Recognised certification levels are: ${market.certificationLevels.join(", ")}. Ask your pilot for their licence or registration number before the flight.`,
  });

  faqs.push({
    question: `Are the drone pilots insured?`,
    answer: `Pilots confirm they hold ${market.insurance} cover when they join the directory. Always ask for a current insurance certificate with your quote.`,
  });

  faqs.push({
    question: `How quickly can I get quotes${city ? ` in ${city.name}` : ""}?`,
    answer: `Your brief is emailed to matched pilots as soon as you submit it. Most clients hear back within 30 minutes during working hours, and we aim for 3 quotes per brief. If no pilot covers your exact location, the nearest pilots in ${market.nameInSentence} are alerted instead.`,
  });

  faqs.push({
    question: `Does ${SITE.name} charge a fee or commission?`,
    answer: `No. Requesting quotes is free for clients and pilots pay 0% commission. You agree the price with your chosen pilot and pay them directly.`,
  });

  return faqs;
}

export function buildJsonLd(context: LandingContext, faqs: Faq[]): Record<string, unknown>[] {
  const { market, city, service } = context;
  const url = absoluteUrl(landingPath(context));
  const services = service ? [service] : SERVICE_LIST;

  const areaServed = city
    ? {
        "@type": "City",
        name: city.name,
        containedInPlace: { "@type": "Country", name: market.name },
        geo: { "@type": "GeoCoordinates", latitude: city.latitude, longitude: city.longitude },
      }
    : { "@type": "Country", name: market.name };

  const priceCurrency: Record<string, string> = {
    uk: "GBP",
    ca: "CAD",
    au: "AUD",
    ie: "EUR",
    ae: "AED",
    za: "ZAR",
    de: "EUR",
    ng: "NGN",
  };

  const serviceSchema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${url}#service`,
    name: landingHeading(context),
    description: landingDescription(context),
    serviceType: service ? service.name : "Commercial drone inspection and aerial capture",
    url,
    areaServed,
    provider: {
      "@type": "Organization",
      name: SITE.name,
      url: absoluteUrl("/"),
    },
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: `Drone services in ${city ? city.name : market.nameInSentence}`,
      itemListElement: services.map((s) => {
        const [from, to] = formatPriceRange(s.slug, market.code)
          .split(" to ")
          .map((value) => Number(value.replace(/[^\d.]/g, "")));
        return {
          "@type": "Offer",
          itemOffered: { "@type": "Service", name: s.name, description: s.summary },
          priceSpecification: {
            "@type": "PriceSpecification",
            priceCurrency: priceCurrency[market.code],
            minPrice: from,
            maxPrice: to,
          },
        };
      }),
    },
  };

  const faqSchema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };

  const crumbs = landingCrumbs(context);

  const breadcrumbSchema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };

  return [serviceSchema, faqSchema, breadcrumbSchema];
}
