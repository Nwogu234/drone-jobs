/**
 * The chart-table backdrop behind a page's first screen: a faint chart grid
 * and a glow. Cyan for client pages, amber for pilot pages.
 */
export default function HeroBackdrop({ tone = "cyan" }: { tone?: "cyan" | "amber" }) {
  return (
    <>
      <div className="chart-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div
        className={`pointer-events-none absolute inset-0 ${
          tone === "amber"
            ? "bg-[radial-gradient(ellipse_at_top_left,rgba(251,191,36,0.10),transparent_55%)]"
            : "bg-[radial-gradient(ellipse_at_top_left,rgba(6,182,212,0.16),transparent_55%)]"
        }`}
        aria-hidden="true"
      />
    </>
  );
}
