/**
 * The ONE file to change for a new project. Everything else in the kit reads
 * its names, prices and rules from here.
 */

/**
 * Public site URL. Set NEXT_PUBLIC_SITE_URL in production. On Vercel it falls
 * back to the project's production domain so canonical URLs are never localhost.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercel) return `https://${vercel.replace(/\/+$/, "")}`;
  return "http://localhost:3000";
}

export const SITE = {
  /** Brand name shown on pages, emails and Stripe receipts. */
  name: "My Project",
  tagline: "One line that says what the site does",
  description: "Two sentences for Google and link previews: who it is for and what they get.",
  url: resolveSiteUrl(),
  /** Short prefix for cookies, so two projects on one computer never mix sign-ins. */
  cookiePrefix: "mp",
  /** The owner's legal name and postal address, shown in every marketing email (UK PECR / US CAN-SPAM). */
  legalFooter: process.env.LEGAL_FOOTER || "Your legal name, Your postal address",
} as const;

export function absoluteUrl(path = "/"): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${SITE.url}${clean === "/" ? "" : clean}`;
}

/**
 * Credits: what a customer buys to use the paid feature (quotes, downloads,
 * AI runs, whatever the project sells). Change sizes and prices here only;
 * the Stripe webhook refuses any pack that is not on this list.
 */
export const CREDITS = {
  currency: "gbp",
  packs: [
    { id: "small", credits: 10, price: 9 },
    { id: "medium", credits: 30, price: 24 },
    { id: "large", credits: 100, price: 69 },
  ],
  /** Free credits a new account starts with (0 to switch off). */
  welcome: 3,
  /** Purchased credits never expire; credits given free expire after this many months (0 = never). */
  freeCreditExpiryMonths: 4,
} as const;

/** Monthly subscription ("Pro"). Set monthlyPrice to 0 to hide it. */
export const SUBSCRIPTION = {
  name: "Pro",
  monthlyPrice: 29,
  /** Credits added each paid month. */
  monthlyCredits: 30,
} as const;

export type CreditPack = (typeof CREDITS.packs)[number];

export function findPack(id: unknown): CreditPack | null {
  return CREDITS.packs.find((p) => p.id === id) ?? null;
}

/**
 * Names that start with this are outside testers (Manus, ChatGPT agent and so
 * on). Their data is kept apart from real users automatically: see lib/test-data.ts.
 */
export const TEST_PREFIX = "TEST QA";
