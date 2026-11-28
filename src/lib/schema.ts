import { SITE, absoluteUrl } from "@/config/site";
import type { Crumb, Faq } from "@/lib/seo";

/** schema.org helpers shared by the guide and hub pages. */

export function faqSchema(path: string, faqs: Faq[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${absoluteUrl(path)}#faq`,
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

export function breadcrumbSchema(crumbs: Crumb[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

export function articleSchema(options: {
  path: string;
  headline: string;
  description: string;
  datePublished: string;
  dateModified?: string;
}): Record<string, unknown> {
  const url = absoluteUrl(options.path);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    headline: options.headline,
    description: options.description,
    url,
    mainEntityOfPage: url,
    datePublished: options.datePublished,
    dateModified: options.dateModified ?? options.datePublished,
    author: { "@type": "Organization", name: SITE.name, url: absoluteUrl("/") },
    publisher: { "@type": "Organization", name: SITE.name, url: absoluteUrl("/") },
  };
}
