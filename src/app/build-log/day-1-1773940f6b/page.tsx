import type { Metadata } from "next";
import Link from "next/link";
import HeroBackdrop from "@/components/HeroBackdrop";
import { SITE } from "@/config/site";
import {
  ARCHITECTURE,
  FEATS,
  HURDLES,
  SECTIONS,
  STATS,
  STILL_OFF,
  TESTING_RULES,
  TIMELINE,
  TRICKS,
} from "./content";

/*
 * Private build log for Day 1 of "a business idea every day for 30 days".
 * Shared by link only: noindex in the page meta, an X-Robots-Tag header
 * (next.config.mjs), never listed in the sitemap and never linked from the
 * site. robots.txt deliberately does not mention it, because robots.txt is
 * public and would reveal the address.
 */
export const metadata: Metadata = {
  title: { absolute: `Day 1 of 30: how ${SITE.name} was built` },
  description: `The build log for ${SITE.name}: what was built in one day, the architecture, the tricks and the hurdles.`,
  robots: {
    index: false,
    follow: false,
    nocache: true,
    noarchive: true,
    nosnippet: true,
    noimageindex: true,
    googleBot: { index: false, follow: false, noimageindex: true, "max-snippet": 0 },
  },
  referrer: "no-referrer",
  alternates: { canonical: null },
  openGraph: null,
};

export default function BuildLogPage() {
  return (
    <div className="pb-16">
      {/* ---------- Day 1 summary ---------- */}
      <section className="relative overflow-hidden border-b border-slate-800">
        <HeroBackdrop />
        <div className="container-page relative max-w-5xl pb-12 pt-8 lg:pt-14">
          <p className="eyebrow">Build log · private link</p>
          <p className="readout mt-4 text-xs text-brand-300">Day 1 of 30 · a business idea every day</p>
          <h1 className="mt-3 text-3xl font-bold leading-tight text-white sm:text-4xl lg:text-5xl">
            {SITE.name}: a working drone pilot marketplace in one day
          </h1>
          <p className="mt-4 max-w-3xl text-lg text-slate-300">
            On 28 November 2026 the idea was &ldquo;a place where anyone can hire a licensed drone pilot&rdquo;. By the
            end of the day it was live at{" "}
            <Link href="/" className="text-brand-300 underline">
              hireadrone.co
            </Link>{" "}
            in 8 countries, with paid pilot credits, automatic quotes, an AI-assisted dispute service, about 2,400 pages
            for search engines and its own sales machine. This page is the record of how.
          </p>

          <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {STATS.map((s) => (
              <div key={s.label} className="card p-4">
                <dt className="readout-label">{s.label}</dt>
                <dd className="readout mt-1 text-2xl font-bold text-white">{s.value}</dd>
              </div>
            ))}
          </dl>

          <h2 className="mt-10 text-xl font-bold text-white">What got done today</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {FEATS.map((f) => (
              <li key={f.title} className="card p-4">
                <p className="font-semibold text-white">{f.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-400">{f.text}</p>
              </li>
            ))}
          </ul>

          <div className="card mt-8 border-amber-500/30 p-5">
            <p className="readout-label text-amber-300">Want to help test it?</p>
            <p className="mt-2 text-slate-300">
              Thank you. Please use the live site and keep to these rules, because real pilots get real emails:
            </p>
            <ul className="mt-3 space-y-1.5 text-sm text-slate-300">
              {TESTING_RULES.map((r) => (
                <li key={r} className="ml-5 list-disc">
                  {r}
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-8 text-sm text-slate-400">
            The full write-up is below: the architecture, the tricks, the hurdles we got round and what is still to
            switch on.
          </p>
        </div>
      </section>

      {/* ---------- Full documentation ---------- */}
      <div className="container-page max-w-3xl pt-10">
        <p className="eyebrow">Full documentation</p>
        <nav aria-label="Contents" className="card mt-5 p-5">
          <p className="readout-label">Contents</p>
          <ol className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
            {SECTIONS.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-brand-300 hover:text-brand-200">
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-2 space-y-3 leading-relaxed text-slate-300 [&_a]:text-brand-300 [&_a]:underline [&_h3]:mt-6 [&_h3]:font-semibold [&_h3]:text-white [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-slate-100 [&_ul]:space-y-1.5">
          {SECTIONS.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-24">
              <h2 className="mt-12 text-2xl font-bold text-white">
                {i + 1}. {s.title}
              </h2>
              <div className="mt-3 space-y-3">{s.body}</div>
              {s.id === "architecture" && <ArchitectureTable />}
              {s.id === "tricks" && <TrickList />}
              {s.id === "hurdles" && <HurdleList />}
              {s.id === "timeline" && <Timeline />}
              {s.id === "still-off" && <StillOff />}
            </section>
          ))}
        </div>

        <p className="readout mt-14 text-xs text-slate-500">
          Written 28 November 2026, from the code, the 12 pull requests and the project notes. No passwords, keys or
          private data appear on this page.
        </p>
      </div>
    </div>
  );
}

function ArchitectureTable() {
  return (
    <div className="mt-5 space-y-3">
      {ARCHITECTURE.map((layer, i) => (
        <div key={layer.name} className="card overflow-hidden">
          <div className="panel-head">
            <span>
              Layer {i + 1} · {layer.name}
            </span>
            <span className="text-slate-500">{layer.tech}</span>
          </div>
          <div className="space-y-2 p-5 text-sm leading-relaxed text-slate-300">{layer.body}</div>
        </div>
      ))}
    </div>
  );
}

function TrickList() {
  return (
    <ol className="mt-5 space-y-3">
      {TRICKS.map((t, i) => (
        <li key={t.title} className="card !ml-0 !list-none p-5">
          <p className="readout text-xs text-brand-300">Trick {String(i + 1).padStart(2, "0")}</p>
          <p className="mt-1 font-semibold text-white">{t.title}</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">{t.text}</p>
        </li>
      ))}
    </ol>
  );
}

function HurdleList() {
  return (
    <div className="mt-5 space-y-3">
      {HURDLES.map((h) => (
        <div key={h.problem} className="card p-5 text-sm leading-relaxed">
          <p className="readout-label text-amber-300">Hurdle</p>
          <p className="mt-1 font-semibold text-white">{h.problem}</p>
          <p className="readout-label mt-3 text-emerald-300">How we got round it</p>
          <p className="mt-1 text-slate-300">{h.fix}</p>
        </div>
      ))}
    </div>
  );
}

function Timeline() {
  return (
    <ol className="mt-5 border-l border-slate-800">
      {TIMELINE.map((t) => (
        <li key={t.time + t.text} className="!ml-0 !list-none py-2 pl-5">
          <span className="readout mr-3 text-xs text-brand-300">{t.time}</span>
          <span className="text-sm text-slate-300">{t.text}</span>
        </li>
      ))}
    </ol>
  );
}

function StillOff() {
  return (
    <div className="mt-5 overflow-x-auto">
      <table className="w-full min-w-[32rem] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-800 text-slate-400">
            <th className="py-2 pr-4 font-medium">Item</th>
            <th className="py-2 font-medium">State</th>
          </tr>
        </thead>
        <tbody>
          {STILL_OFF.map((row) => (
            <tr key={row.item} className="border-b border-slate-800/60 align-top">
              <td className="py-2 pr-4 text-slate-200">{row.item}</td>
              <td className="py-2 text-slate-400">{row.state}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
