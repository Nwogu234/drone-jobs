import type { MetadataRoute } from "next";
import { SITE } from "@/config/site";

/** Lets pilots add the site to their home screen, which iPhones need for job alerts. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name,
    short_name: SITE.name,
    description: "New drone jobs near you, the second they're posted.",
    start_url: "/pilot/bids",
    display: "standalone",
    background_color: "#020617",
    theme_color: "#020617",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
