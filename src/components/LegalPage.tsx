import Link from "next/link";
import { LEGAL } from "@/config/legal";

export function LegalShell({ eyebrow, title, intro, toc, children }: {
  eyebrow: string;
  title: string;
  intro: React.ReactNode;
  toc: { id: string; title: string }[];
  children: React.ReactNode;
}) {
  return (
    <div className="container-page max-w-3xl pb-14 pt-6 lg:pt-10">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-3 text-3xl font-bold text-white">{title}</h1>
      <p className="readout mt-2 text-xs text-slate-500">Last updated {LEGAL.updated}</p>
      <div className="mt-6 space-y-3 text-slate-300">{intro}</div>
      <nav aria-label="Contents" className="card mt-8 p-5">
        <p className="readout-label">Contents</p>
        <ol className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
          {toc.map((s, i) => (
            <li key={s.id}>
              <Link href={`#${s.id}`} className="text-brand-300 hover:text-brand-200">
                {i + 1}. {s.title}
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      <div className="legal-body">{children}</div>
    </div>
  );
}

export function Section({ id, n, title, children }: { id: string; n: number; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mt-10 text-xl font-bold text-white">
        {n}. {title}
      </h2>
      <div className="mt-3 space-y-3 leading-relaxed text-slate-300 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5 [&_strong]:text-slate-100 [&_a]:text-brand-300 [&_a]:underline">
        {children}
      </div>
    </section>
  );
}

export function ContactBlock() {
  return (
    <ul>
      {LEGAL.ownerName && <li>Owner: {LEGAL.ownerName} (sole trader)</li>}
      {LEGAL.address ? <li>Address: {LEGAL.address}</li> : <li>Based in {LEGAL.region}</li>}
      {LEGAL.contactEmail ? (
        <li>
          Email: <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
        </li>
      ) : (
        <li>Email: reply to any email we have sent you</li>
      )}
    </ul>
  );
}
