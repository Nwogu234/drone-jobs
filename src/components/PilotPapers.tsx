"use client";

import { useRef, useState, type FormEvent } from "react";
import { createClient } from "@supabase/supabase-js";
import { MAX_PROOF_BYTES, PAPERS_BUCKET, PROOF_TYPES, type PapersDraft } from "@/config/papers";

interface Props {
  token: string;
  initial: PapersDraft;
  certificateHint: string;
  /** False until the database table exists. */
  enabled: boolean;
}

type Status = { tone: "info" | "ok" | "error"; text: string } | null;
type Reply = { ok?: boolean; error?: string; papers?: PapersDraft; path?: string; uploadToken?: string; url?: string };

/** Some phones give no file type for HEIC photos, so fall back to the file's ending. */
function mimeOf(file: File): string {
  if (file.type) return file.type.toLowerCase();
  const ending = file.name.split(".").pop()?.toLowerCase();
  return Object.keys(PROOF_TYPES).find((type) => PROOF_TYPES[type] === ending) ?? "";
}

/** Certificate and insurance on the pilot desk. Every field is optional. */
export default function PilotPapers({ token, initial, certificateHint, enabled }: Props) {
  const [papers, setPapers] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const today = new Date().toISOString().slice(0, 10);
  const expired = Boolean(papers.insuranceExpiresOn) && papers.insuranceExpiresOn < today;

  const set = (field: keyof PapersDraft, value: string | boolean) => {
    setPapers((p) => ({ ...p, [field]: value }));
    setStatus(null);
  };

  async function call(body: Record<string, unknown>): Promise<Reply> {
    const res = await fetch("/api/pilot/papers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, ...body }),
    });
    const data = (await res.json().catch(() => ({}))) as Reply;
    if (!res.ok || !data.ok) throw new Error(data.error || "Not saved. Try again.");
    return data;
  }

  async function run(working: string, job: () => Promise<string | null>) {
    setBusy(true);
    setStatus({ tone: "info", text: working });
    try {
      const done = await job();
      setStatus(done ? { tone: "ok", text: done } : null);
    } catch (error) {
      const text = error instanceof Error && !/fetch/i.test(error.message) ? error.message : "Check your connection and try again.";
      setStatus({ tone: "error", text });
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  // Only the file name comes back changed, so typed details that are not saved yet stay put.
  const keepFile = (reply: Reply) => setPapers((p) => ({ ...p, proofName: reply.papers?.proofName ?? null }));

  function save(event: FormEvent) {
    event.preventDefault();
    void run("Saving…", async () => {
      const reply = await call({ action: "save", ...papers });
      if (reply.papers) setPapers(reply.papers);
      return "Saved. Your profile is updated.";
    });
  }

  function addFile(file: File | undefined) {
    if (!file) return;
    void run("Uploading your proof of insurance…", async () => {
      const type = mimeOf(file);
      if (!PROOF_TYPES[type]) throw new Error("Choose a PDF or a photo (JPG, PNG, WEBP or HEIC).");
      if (file.size > MAX_PROOF_BYTES) throw new Error("The file can be up to 10 MB.");
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) throw new Error("Uploads are not available right now.");
      const ticket = await call({ action: "upload", mimeType: type, size: file.size });
      const { error } = await createClient(url, key, { auth: { persistSession: false } })
        .storage.from(PAPERS_BUCKET)
        .uploadToSignedUrl(ticket.path ?? "", ticket.uploadToken ?? "", file, { contentType: type });
      if (error) throw new Error("The file was not uploaded. Try again.");
      keepFile(await call({ action: "attach", path: ticket.path, fileName: file.name }));
      return "Proof of insurance added.";
    });
  }

  function share(on: boolean) {
    set("shareProof", on);
    void run("Saving…", async () => {
      try {
        await call({ action: "share", on });
      } catch (error) {
        setPapers((p) => ({ ...p, shareProof: !on }));
        throw error;
      }
      return on ? "Clients you have quoted can open your proof." : "Your proof is private again.";
    });
  }

  function view() {
    // Opened before the request, or phones block it as a pop-up.
    const tab = window.open("", "_blank");
    void run("Opening your file…", async () => {
      try {
        const { url } = await call({ action: "view" });
        if (tab && url) {
          tab.opener = null;
          tab.location.href = url;
        }
        return null;
      } catch (error) {
        tab?.close();
        throw error;
      }
    });
  }

  function remove() {
    void run("Removing the file…", async () => {
      keepFile(await call({ action: "remove" }));
      return "File removed.";
    });
  }

  return (
    <section id="papers" aria-labelledby="papers-title" className="card scroll-mt-24 overflow-hidden">
      <div className="panel-head">
        <span className="!text-amber-300">Certificate and insurance</span>
        <span className="text-slate-500">Optional</span>
      </div>
      <form onSubmit={save} className="p-5 sm:p-6">
        <h2 id="papers-title" className="text-xl font-bold text-white">
          Have your papers ready for clients
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
          Add what you have and leave the rest. You are listed and can quote either way. Your public profile only says
          that you added these. The certificate and insurer details go to clients you quote.
        </p>
        {!enabled ? (
          <p className="mt-4 text-sm text-amber-200">This section switches on shortly.</p>
        ) : (
          <>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="papers-number" className="label">
                  Operator certificate number
                </label>
                <input
                  id="papers-number"
                  className="input"
                  maxLength={80}
                  value={papers.certificateNumber}
                  onChange={(e) => set("certificateNumber", e.target.value)}
                  aria-describedby="papers-number-hint"
                  autoComplete="off"
                />
                <p id="papers-number-hint" className="mt-1.5 text-xs text-slate-400">
                  {certificateHint}
                </p>
              </div>
              <div>
                <label htmlFor="papers-holder" className="label">
                  Name the certificate is held in
                </label>
                <input
                  id="papers-holder"
                  className="input"
                  maxLength={120}
                  value={papers.certificateHolder}
                  onChange={(e) => set("certificateHolder", e.target.value)}
                  autoComplete="off"
                />
                <p className="mt-1.5 text-xs text-slate-400">Your business, or the company whose certificate you fly under.</p>
              </div>
              <div>
                <label htmlFor="papers-insurer" className="label">
                  Insurance company
                </label>
                <input
                  id="papers-insurer"
                  className="input"
                  maxLength={120}
                  value={papers.insurer}
                  onChange={(e) => set("insurer", e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div>
                <label htmlFor="papers-expires" className="label">
                  Insurance end date
                </label>
                <input
                  id="papers-expires"
                  type="date"
                  className="input"
                  value={papers.insuranceExpiresOn}
                  onChange={(e) => set("insuranceExpiresOn", e.target.value)}
                />
                {expired && (
                  <p className="mt-1.5 text-xs text-amber-200">
                    This date has passed, so clients do not see your insurance details. Add your new policy.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-slate-700 bg-slate-950/40 p-4">
              <p className="text-sm font-semibold text-white">Proof of insurance</p>
              <p className="mt-1 break-words text-sm text-slate-400">
                {papers.proofName ? `Added: ${papers.proofName}` : "Your insurance certificate as a PDF or photo, up to 10 MB. It is kept private."}
              </p>
              <input
                ref={fileInput}
                id="papers-file"
                type="file"
                accept={[...Object.keys(PROOF_TYPES), ".heic", ".heif"].join(",")}
                className="sr-only"
                tabIndex={-1}
                aria-label="Proof of insurance file"
                onChange={(e) => addFile(e.target.files?.[0])}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => fileInput.current?.click()}>
                  {papers.proofName ? "Replace file" : "Choose a file"}
                </button>
                {papers.proofName && (
                  <>
                    <button type="button" className="btn-secondary" disabled={busy} onClick={view}>
                      View
                    </button>
                    <button type="button" className="btn-secondary !text-red-300" disabled={busy} onClick={remove}>
                      Remove
                    </button>
                  </>
                )}
              </div>
              <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm text-slate-200">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-400"
                  checked={papers.shareProof}
                  disabled={busy}
                  onChange={(e) => share(e.target.checked)}
                />
                <span>Let clients I have quoted open this file, so they do not need to ask me for it.</span>
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-4">
              <button type="submit" className="btn-amber" disabled={busy}>
                Save details
              </button>
              {status && (
                <p
                  role={status.tone === "error" ? "alert" : "status"}
                  className={`text-sm ${
                    status.tone === "error" ? "text-red-300" : status.tone === "ok" ? "text-emerald-300" : "text-slate-300"
                  }`}
                >
                  {status.text}
                </p>
              )}
            </div>
          </>
        )}
      </form>
    </section>
  );
}
