import { SITE } from "@/config/kit";

/** Placeholder home page. Each project replaces this with its own. */
export default function HomePage() {
  return (
    <section style={{ maxWidth: 720, margin: "64px auto", padding: "0 16px" }}>
      <h1>{SITE.name}</h1>
      <p>{SITE.tagline}</p>
    </section>
  );
}
