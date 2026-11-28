import Breadcrumbs from "@/components/Breadcrumbs";
import HeroBackdrop from "@/components/HeroBackdrop";
import type { Crumb } from "@/lib/seo";

/** First screen for guide, hub and pilot-jobs pages. */
export default function GuideHero({
  crumbs,
  eyebrow,
  title,
  intro,
  tone = "cyan",
  children,
}: {
  crumbs: Crumb[];
  eyebrow: string;
  title: string;
  intro: string;
  tone?: "cyan" | "amber";
  children?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-slate-800">
      <HeroBackdrop tone={tone} />
      <div className="container-page relative pb-8 pt-6 lg:py-14">
        <Breadcrumbs crumbs={crumbs} className="hidden sm:block" />
        <p className={`eyebrow mt-5 hidden sm:block ${tone === "amber" ? "eyebrow-amber" : ""}`}>{eyebrow}</p>
        <h1 className="max-w-4xl text-balance text-[2.125rem] font-extrabold leading-[1.1] tracking-tight text-white sm:mt-3 sm:text-4xl lg:text-[2.6rem]">
          {title}
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-300">{intro}</p>
        {children && <div className="mt-6 flex flex-col gap-3 sm:flex-row">{children}</div>}
        <Breadcrumbs crumbs={crumbs} variant="phone" className="mt-4 sm:hidden" />
      </div>
    </section>
  );
}
