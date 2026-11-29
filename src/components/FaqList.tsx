import type { Faq } from "@/lib/seo";

/** Open-and-close FAQ list. Pair it with `faqSchema` for the JSON-LD. */
export default function FaqList({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="mt-6 space-y-3">
      {faqs.map((faq) => (
        <details key={faq.question} className="card group px-4 py-3 sm:p-5">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-4 font-semibold text-white">
            {faq.question}
            <span className="inline-block shrink-0 text-xl leading-none text-brand-300 transition group-open:rotate-45" aria-hidden="true">
              +
            </span>
          </summary>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}
