import { Fragment } from "react";
import { type Inline, parseMarkdown } from "@/lib/handbook";

function InlineText({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((part, i) => {
        if (part.type === "bold") return <strong key={i} className="font-semibold text-white">{part.value}</strong>;
        if (part.type === "link") {
          const external = !part.href.startsWith("/");
          return (
            <a
              key={i}
              href={part.href}
              className="break-words text-brand-300 underline underline-offset-2 hover:text-brand-200"
              {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              {part.text}
            </a>
          );
        }
        return <Fragment key={i}>{part.value}</Fragment>;
      })}
    </>
  );
}

/** Renders handbook text as React elements. Never injects HTML. */
export default function HandbookBody({ source }: { source: string }) {
  const blocks = parseMarkdown(source);
  return (
    <div className="space-y-3 text-sm leading-relaxed text-slate-300">
      {blocks.map((block, i) => {
        switch (block.type) {
          case "heading":
            return block.level === 2 ? (
              <h3 key={i} className="pt-2 text-base font-semibold text-white">
                <InlineText parts={block.inline} />
              </h3>
            ) : (
              <h4 key={i} className="pt-1 font-semibold text-slate-100">
                <InlineText parts={block.inline} />
              </h4>
            );
          case "paragraph":
            return (
              <p key={i}>
                <InlineText parts={block.inline} />
              </p>
            );
          case "bullets":
            return (
              <ul key={i} className="list-disc space-y-1 pl-5">
                {block.items.map((item, j) => (
                  <li key={j}>
                    <InlineText parts={item} />
                  </li>
                ))}
              </ul>
            );
          case "steps":
            return (
              <ol key={i} className="list-decimal space-y-1.5 pl-5 marker:font-semibold marker:text-brand-300">
                {block.items.map((item, j) => (
                  <li key={j}>
                    <InlineText parts={item} />
                  </li>
                ))}
              </ol>
            );
          case "quote":
            return (
              <blockquote key={i} className="rounded-lg border-l-4 border-brand-500/60 bg-slate-900/70 px-4 py-3 text-slate-200">
                {block.lines.map((line, j) => (
                  <p key={j} className={line.length === 0 ? "h-2" : undefined}>
                    <InlineText parts={line} />
                  </p>
                ))}
              </blockquote>
            );
          case "image":
            return (
              <figure key={i} className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={block.src} alt={block.alt} loading="lazy" className="w-full" />
                {block.alt && <figcaption className="px-3 py-2 text-xs text-slate-500">{block.alt}</figcaption>}
              </figure>
            );
        }
      })}
    </div>
  );
}
