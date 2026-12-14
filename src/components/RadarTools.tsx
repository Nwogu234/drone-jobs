"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

interface ScanResponse {
  skipped?: string;
  found?: number;
  checked?: number;
  added?: number;
  notes?: string[];
  error?: string;
  muse?: { enabled?: boolean; sent?: number } | null;
}

async function scan(auto: boolean): Promise<ScanResponse> {
  const response = await fetch("/api/admin/radar/scan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ auto }),
  });
  const data = (await response.json().catch(() => ({}))) as ScanResponse;
  if (!response.ok) throw new Error(data.error ?? "The scan did not finish.");
  return data;
}

/** "Look for new posts" button. Also scans quietly when the page opens and the last scan is old. */
export function RadarScanButton({ autoScan }: { autoScan: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!autoScan || started.current) return;
    started.current = true;
    setBusy(true);
    setMessage("Looking for new posts…");
    scan(true)
      .then((result) => {
        setMessage(result.added ? `${result.added} new post${result.added === 1 ? "" : "s"} added.` : null);
        if (result.added) router.refresh();
      })
      .catch(() => setMessage(null))
      .finally(() => setBusy(false));
  }, [autoScan, router]);

  async function run() {
    setBusy(true);
    setMessage("Looking for new posts. This can take up to a minute…");
    try {
      const result = await scan(false);
      if (result.skipped) setMessage("It looked a few minutes ago. Try again shortly.");
      else {
        setMessage(
          `Checked ${result.checked ?? 0} new post${result.checked === 1 ? "" : "s"}, added ${result.added ?? 0} to the queue.` +
            (result.muse?.sent ? ` Emailed ${result.muse.sent} to Muse.` : "") +
            (result.notes?.length ? ` Note: ${result.notes[0]}` : ""),
        );
        router.refresh();
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The scan did not finish.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="btn-primary !px-4 !py-2" onClick={run} disabled={busy}>
        {busy ? "Looking…" : "Look for new posts"}
      </button>
      {message && <p className="text-sm text-slate-400">{message}</p>}
    </div>
  );
}

/** Paste a post found by hand (Facebook group, Nextdoor, WhatsApp) and get a reply drafted. */
export function RadarPasteBox() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [where, setWhere] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/radar/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, url, where }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not add it.");
      setText("");
      setUrl("");
      setWhere("");
      setMessage("Added to the top of the queue with a drafted reply.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not add it.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card p-5">
      <h2 className="text-lg font-semibold text-white">Found a job post yourself?</h2>
      <p className="mt-1 text-sm text-slate-400">
        Facebook groups, Nextdoor, Instagram and WhatsApp groups can&apos;t be searched automatically. Paste the post
        here and a reply is drafted for you.
      </p>
      <label htmlFor="paste-text" className="label mt-4">
        The post
      </label>
      <textarea
        id="paste-text"
        className="input min-h-[6rem] text-sm"
        value={text}
        onChange={(e) => setText(e.target.value)}
        required
        minLength={15}
      />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="paste-url" className="label">
            Link to the post (optional)
          </label>
          <input id="paste-url" type="url" className="input text-sm" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <div>
          <label htmlFor="paste-where" className="label">
            Where you found it (optional)
          </label>
          <input
            id="paste-where"
            className="input text-sm"
            placeholder="e.g. Leeds Homeowners Facebook group"
            value={where}
            onChange={(e) => setWhere(e.target.value)}
          />
        </div>
      </div>
      <button type="submit" className="btn-primary mt-4 !px-4 !py-2" disabled={busy}>
        {busy ? "Drafting…" : "Draft a reply"}
      </button>
      {message && <p className="mt-3 text-sm text-slate-300">{message}</p>}
    </form>
  );
}
