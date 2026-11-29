import type { Rundown } from "@/lib/dispute-ai";
import type { Dispute, Evidence } from "@/lib/disputes";

export function formatDay(value: string | null | undefined): string {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

export function sizeText(bytes: number): string {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const STEPS: { key: string; label: string }[] = [
  { key: "draft", label: "Complaint" },
  { key: "awaiting_response", label: "Defence" },
  { key: "awaiting_review", label: "AI review and admin check" },
  { key: "decided", label: "Decision" },
];

export function StatusTrack({ status }: { status: Dispute["status"] }) {
  const current = status === "appealed" ? 3 : status === "awaiting_info" ? 2 : STEPS.findIndex((s) => s.key === status);
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Case progress">
      {STEPS.map((step, i) => {
        const done = i < current || status === "decided";
        const active = i === current && status !== "decided";
        return (
          <li key={step.key} className="min-w-0">
            <span className={`block h-1.5 rounded-full ${done ? "bg-emerald-400" : active ? "bg-brand-400" : "bg-slate-800"}`} />
            <span className={`readout mt-1.5 block truncate text-[10px] sm:text-[11px] ${active ? "text-brand-300" : done ? "text-emerald-300" : "text-slate-500"}`}>
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function List({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  if (!items.length) return null;
  return (
    <div className="mt-4">
      <p className={`readout-label ${tone}`}>{title}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function RundownView({ title, rundown, showFlags = false }: { title: string; rundown: Rundown; showFlags?: boolean }) {
  return (
    <div className="card overflow-hidden">
      <div className="panel-head">
        <span>{title}</span>
        <span className="text-slate-500">AI rundown</span>
      </div>
      <div className="p-5">
        <p className="text-sm leading-relaxed text-slate-200">{rundown.summary}</p>
        <List title="Backed by their evidence" items={rundown.supported} tone="!text-emerald-300" />
        <List title="Said, but not proven yet" items={rundown.claims} tone="!text-amber-300" />
        <List title="Missing evidence" items={rundown.gaps} tone="" />
        {showFlags && <List title="Red flags (admin only)" items={rundown.red_flags} tone="!text-red-300" />}
      </div>
    </div>
  );
}

export function EvidenceList({ files, hrefFor, empty }: { files: Evidence[]; hrefFor: (file: Evidence) => string; empty: string }) {
  if (!files.length) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <ul className="space-y-2">
      {files.map((f) => (
        <li key={f.id}>
          <a
            href={hrefFor(f)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 text-sm hover:border-brand-400/60"
          >
            <span className="min-w-0 truncate text-brand-200">{f.file_name}</span>
            <span className="readout shrink-0 text-[11px] text-slate-500">
              {f.mime_type === "application/pdf" ? "PDF" : f.mime_type.split("/")[0]} · {sizeText(f.size_bytes)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Statement({ title, text }: { title: string; text: string | null }) {
  return (
    <div className="card overflow-hidden">
      <div className="panel-head">{title}</div>
      <p className="whitespace-pre-wrap p-5 text-sm leading-relaxed text-slate-200">{text || "No statement."}</p>
    </div>
  );
}
