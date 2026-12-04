/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    // The old Vercel address shows the same pages as hireadrone.co. Send visitors
    // and search engines to the real domain so Google sees one copy of each page.
    // API routes stay reachable on the old address for webhooks and crons.
    const oldHost = [{ type: "host", value: "drone-jobs.vercel.app" }];
    return [
      // Google sometimes reads a "$" marker in Next.js page data as a link and
      // tries hireadrone.co/$ (404). Send it to the home page instead.
      { source: "/\\$", destination: "/", permanent: true },
      { source: "/", has: oldHost, destination: "https://hireadrone.co/", permanent: true },
      {
        source: "/:path((?!api/|_next/|_vercel/).+)",
        has: oldHost,
        destination: "https://hireadrone.co/:path",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        // Private build logs: shared by link only, never indexed or cached by search engines.
        source: "/build-log/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet, noimageindex" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;
