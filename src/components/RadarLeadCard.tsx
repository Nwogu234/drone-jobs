"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { RadarLead } from "@/lib/radar/types";

const SOURCE_LABELS: Record<RadarLead["source"], string> = {
  reddit: "Reddit",
  bluesky: "Bluesky",
  web: "Web",
  manual: "Added by hand",
};

function timeAgo(value: string | null): string {
  if (!value) return "";
  const minutes = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export interface RadarWorker {
  id: string;
  name: string;
}

export default function RadarLeadCard({
  lead,
  serviceName,
  workers,
  canAssign,
  handledByName,
}: {
  lead: RadarLead;
  serviceName: string | null;
  workers: RadarWorker[];
  canAssign: boolean;
  handledByName: string | null;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(lead.draft_reply);
  const [replyUrl, setReplyUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [askLink, setAskLink] = useState(false);

  async function act(action: string, extra: Record<string, unknown> = {}, refresh = true) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/radar/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: lead.id, action, ...extra }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Something went wrong.");
      if (refresh) router.refresh();
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function copyAndOpen() {
    try {
      await navigator.clipboard.writeText(draft);
      setMessage("Reply copied. Paste it as a comment on the post, then come back and press Done.");
    } catch {
      setMessage("Could not copy automatically. Select the reply text and copy it.");
    }
    if (lead.url) window.open(lead.url, "_blank", "noopener,noreferrer");
    setAskLink(true);
    if (draft !== lead.draft_reply) await act("draft", { draft }, false);
    await act("claim", {}, false);
  }

  const body = lead.body || "";
  const long = body.length > 420;
  const isOpen = lead.status === "new";

  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="badge border-slate-700 bg-slate-800 text-slate-200">{SOURCE_LABELS[lead.source]}</span>
        <span
          className={`badge ${
            lead.confidence >= 80
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-amber-400/50 bg-amber-400/10 text-amber-200"
          }`}
        >
          {lead.confidence}% sure it is a job
        </span>
        {serviceName && <span className="badge border-slate-700 bg-slate-900 text-slate-300">{serviceName}</span>}
        {lead.location && <span className="badge border-slate-700 bg-slate-900 text-slate-300">📍 {lead.location}</span>}
        <span className="text-slate-500">
          {lead.author ? `${lead.author} · ` : ""}
          {timeAgo(lead.posted_at ?? lead.found_at)}
        </span>
      </div>

      {lead.title && <h3 className="mt-3 text-lg font-semibold text-white">{lead.title}</h3>}
      <p className="mt-2 whitespace-pre-line text-sm text-slate-300">
        {long && !expanded ? `${body.slice(0, 420)}…` : body}
      </p>
      {long && (
        <button type="button" className="prose-link mt-1 text-sm" onClick={() => setExpanded((v) => !v)}>
          {expanded ? "Show less" : "Show the whole post"}
        </button>
      )}
      {lead.reason && <p className="mt-2 text-xs text-slate-500">Why it is here: {lead.reason}</p>}

      {isOpen ? (
        <>
          <label htmlFor={`draft-${lead.id}`} className="label mt-4">
            Reply to post (edit it so it sounds like you)
          </label>
          <textarea
            id={`draft-${lead.id}`}
            className="input min-h-[8rem] text-sm"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (draft !== lead.draft_reply) void act("draft", { draft }, false);
            }}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary !px-4 !py-2" disabled={busy || !draft} onClick={copyAndOpen}>
              {lead.url ? "Copy reply & open post" : "Copy reply"}
            </button>
            <button
              type="button"
              className="btn-secondary !px-4 !py-2"
              disabled={busy}
              onClick={() => (askLink ? act("posted", { replyUrl }) : setAskLink(true))}
            >
              Done, I posted it
            </button>
            <button type="button" className="btn-secondary !px-4 !py-2" disabled={busy} onClick={() => act("skip")}>
              Not a job
            </button>
            {canAssign && (
              <select
                className="input !w-auto !py-2 text-sm"
                aria-label="Assign to"
                value={lead.assigned_to ?? ""}
                disabled={busy}
                onChange={(e) => act("assign", { assignTo: e.target.value || null })}
              >
                <option value="">Anyone can take it</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    Assigned to {w.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          {askLink && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="url"
                className="input !w-full text-sm sm:!w-96"
                placeholder="Link to your comment (optional, helps us check)"
                value={replyUrl}
                onChange={(e) => setReplyUrl(e.target.value)}
              />
              <button type="button" className="btn-primary !px-4 !py-2" disabled={busy} onClick={() => act("posted", { replyUrl })}>
                Save as done
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-400">
          <span>
            {lead.status === "posted" ? "Posted" : "Skipped"}
            {handledByName ? ` by ${handledByName}` : ""} {timeAgo(lead.handled_at)}
          </span>
          {lead.reply_url && (
            <a href={lead.reply_url} target="_blank" rel="noopener noreferrer" className="prose-link">
              See the comment
            </a>
          )}
          {lead.url && (
            <a href={lead.url} target="_blank" rel="noopener noreferrer" className="prose-link">
              Open post
            </a>
          )}
          <button type="button" className="btn-secondary !px-3 !py-1.5" disabled={busy} onClick={() => act("reopen")}>
            Put back in queue
          </button>
        </div>
      )}
      {message && <p className="mt-3 text-sm text-amber-200">{message}</p>}
    </article>
  );
}
