/**
 * Security headers on every page (Hire a Drone only had these on some pages;
 * the kit turns them on everywhere from day one).
 *
 * OLD_HOST: when the site moves from the free xxx.vercel.app address to its
 * own domain, set OLD_HOST=xxx.vercel.app and NEXT_PUBLIC_SITE_URL to the new
 * domain in Vercel, so Google sees one copy of each page (API routes stay on
 * the old address for webhooks).
 */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(self)" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/account/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
  async redirects() {
    const oldHost = process.env.OLD_HOST;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    if (!oldHost || !siteUrl) return [];
    const has = [{ type: "host", value: oldHost }];
    return [
      { source: "/", has, destination: `${siteUrl}/`, permanent: true },
      { source: "/:path((?!api/|_next/|_vercel/).+)", has, destination: `${siteUrl}/:path`, permanent: true },
    ];
  },
};

export default nextConfig;
