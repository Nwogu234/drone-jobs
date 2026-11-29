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
  name: "Hire a Drone",
  legalName: "Hire a Drone",
  tagline: "Get up to 3 Quotes from Licensed, Insured Local Drone Pilots, Often in 30 Minutes",
  description:
    "Commercial B2B drone inspection and aerial capture directory. Post one brief and get quotes from licensed, insured local drone pilots for roof inspections, thermal and solar surveys, construction mapping, aerial media and LiDAR.",
  url: resolveSiteUrl(),
  foundingSpotsPerCountry: 25,
  proUpgradeUrl: process.env.NEXT_PUBLIC_PRO_UPGRADE_URL || "/join#pro",
} as const;

export function absoluteUrl(path = "/"): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${SITE.url}${clean === "/" ? "" : clean}`;
}

/** Default share image (src/app/opengraph-image.tsx), for pages that set their own openGraph. */
export const DEFAULT_OG_IMAGES = [{ url: "/opengraph-image", width: 1200, height: 630 }];
