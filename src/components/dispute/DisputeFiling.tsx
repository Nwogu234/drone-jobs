"use client";

import { createClient } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

interface Category {
  value: string;
  label: string;
}

interface UploadedFile {
  id: string;
  name: string;
  size: number;
}

interface Props {
  token: string;
  party: "claimant" | "respondent";
  categories: Category[];
  maxFiles: number;
  maxBytes: number;
  bucket: string;
  accept: string;
  existing: UploadedFile[];
  /** When set, this form answers follow-up questions instead of sending a statement. */
  questions?: { id: string; question: string }[];
  dueDate?: string;
  maxAnswerChars?: number;
}

function sizeText(bytes: number): string {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function DisputeFiling({
  token,
  party,
  categories,
  maxFiles,
  maxBytes,
  bucket,
  accept,
  existing,
  questions,
  dueDate,
  maxAnswerChars = 3000,
}: Props) {
  const answering = Boolean(questions?.length);
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<UploadedFile[]>(existing);
  const [uploading, setUploading] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      setError("Uploads are not available right now.");
      return;
    }
    const storage = createClient(url, key, { auth: { persistSession: false } }).storage.from(bucket);
    let count = files.length;
    for (const file of Array.from(list)) {
      if (count >= maxFiles) {
        setError(`You can add up to ${maxFiles} files.`);
        break;
      }
      if (file.size > maxBytes) {
        setError(`${file.name} is over ${Math.round(maxBytes / 1024 / 1024)} MB. Trim it to the part that matters.`);
        continue;
      }
      setUploading(file.name);
      try {
        const res = await fetch(`/api/disputes/${token}/upload`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ file_name: file.name, mime_type: file.type || "application/octet-stream", size: file.size }),
        });
        const ticket = (await res.json()) as { ok: boolean; id?: string; path?: string; uploadToken?: string; error?: string };
        if (!ticket.ok || !ticket.path || !ticket.uploadToken || !ticket.id) {
          setError(ticket.error ?? `${file.name} was not uploaded.`);
          continue;
        }
        const { error: uploadError } = await storage.uploadToSignedUrl(ticket.path, ticket.uploadToken, file, {
          contentType: file.type,
        });
        if (uploadError) {
          setError(`${file.name} was not uploaded. Try again.`);
          continue;
        }
        count += 1;
        setFiles((prev) => [...prev, { id: ticket.id as string, name: file.name, size: file.size }]);
      } catch {
        setError(`${file.name} was not uploaded. Check your connection.`);
      }
    }
    setUploading(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function remove(id: string) {
    await fetch(`/api/disputes/${token}/upload`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => null);
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploading) return;
    setBusy(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      const res = answering
        ? await fetch(`/api/disputes/${token}/answer`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              answers: Object.fromEntries((questions ?? []).map((q) => [q.id, form.get(`answer-${q.id}`)])),
              evidence_ids: files.map((f) => f.id),
            }),
          })
        : await fetch(`/api/disputes/${token}/submit`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              statement: form.get("statement"),
              category: form.get("category"),
              amount: form.get("amount"),
              currency: form.get("currency"),
              evidence_ids: files.map((f) => f.id),
            }),
          });
      const result = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; error?: string };
      if (!result.ok) {
        setError(result.error ?? (answering ? "Your answers were not sent. Try again." : "Your side was not sent. Try again."));
        setBusy(false);
        return;
      }
      router.refresh();
    } catch {
      setError(`Your ${answering ? "answers were" : "side was"} not sent. Check your connection and try again.`);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className={`card overflow-hidden ${answering ? "border-amber-400/40" : ""}`}>
      <div className="panel-head">{answering ? "Questions for you" : party === "claimant" ? "Your complaint" : "Your defence"}</div>
      <div className="p-5 sm:p-6">
        {answering && (
          <>
            <p className="text-sm text-slate-300">
              Before we decide, we need a little more information from you.{dueDate ? <> Please answer by <strong>{dueDate}</strong>.</> : null} If you
              do not, the case is decided on the evidence we have.
            </p>
            <ol className="mt-4 space-y-4">
              {(questions ?? []).map((q, i) => (
                <li key={q.id}>
                  <label htmlFor={`dl-answer-${q.id}`} className="label">
                    {i + 1}. {q.question}
                  </label>
                  <textarea
                    id={`dl-answer-${q.id}`}
                    name={`answer-${q.id}`}
                    className="input min-h-[110px]"
                    required
                    minLength={2}
                    maxLength={maxAnswerChars}
                    placeholder="Your answer. If you have proof, add it below."
                  />
                </li>
              ))}
            </ol>
          </>
        )}

        {!answering && party === "claimant" && (
          <>
            <label htmlFor="dl-category" className="label">What is the problem?</label>
            <select id="dl-category" name="category" className="input" required defaultValue="">
              <option value="" disabled>Choose one</option>
              {categories.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>

            <div className="mt-4 grid grid-cols-[1fr_7rem] gap-2">
              <div>
                <label htmlFor="dl-amount" className="label">Amount in dispute (optional)</label>
                <input id="dl-amount" name="amount" inputMode="decimal" className="input" placeholder="250" />
              </div>
              <div>
                <label htmlFor="dl-currency" className="label">Currency</label>
                <select id="dl-currency" name="currency" className="input" defaultValue="GBP">
                  {["GBP", "EUR", "USD", "CAD", "AUD", "AED", "ZAR", "NGN"].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
          </>
        )}

        {!answering && (
        <>
        <label htmlFor="dl-statement" className={`label ${party === "claimant" ? "mt-4" : ""}`}>
          {party === "claimant" ? "What happened?" : "Your side of the story"}
        </label>
        <textarea
          id="dl-statement"
          name="statement"
          className="input min-h-[180px]"
          required
          minLength={40}
          maxLength={6000}
          placeholder={
            party === "claimant"
              ? "Say what was agreed (price, date, what would be delivered), what actually happened, and what you want now."
              : "Answer each point. Say what was agreed, what you did, and point to your evidence."
          }
        />
        </>
        )}
        <p className="mt-1 text-xs text-slate-500">Stick to facts and dates. Do not include bank details or passwords.</p>

        <p className="label mt-5">{answering ? "More evidence (optional)" : "Evidence"}</p>
        <p className="text-sm text-slate-400">
          Screenshots of messages, the quote or invoice, payment receipts, photos and videos of the work. Up to {maxFiles} files, {Math.round(maxBytes / 1024 / 1024)} MB each.
          Our AI reads photos and PDFs. Videos are watched by our team.
        </p>
        <ul className="mt-3 space-y-2">
          {files.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 text-sm">
              <span className="min-w-0 truncate text-slate-200">{f.name}</span>
              <span className="flex shrink-0 items-center gap-3">
                <span className="readout text-[11px] text-slate-500">{sizeText(f.size)}</span>
                <button type="button" onClick={() => remove(f.id)} className="text-red-300 hover:text-red-200">Remove</button>
              </span>
            </li>
          ))}
          {uploading && (
            <li className="rounded-lg border border-dashed border-brand-400/40 px-3 py-2 text-sm text-brand-200" role="status">
              Uploading {uploading}…
            </li>
          )}
        </ul>
        <label className="btn-secondary mt-3 w-full cursor-pointer sm:w-auto">
          Add files
          <input ref={fileInput} type="file" multiple accept={accept} className="sr-only" onChange={(e) => upload(e.target.files)} />
        </label>

        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>
        )}

        <button type="submit" className="btn-primary mt-6 w-full" disabled={busy || Boolean(uploading)}>
          {busy
            ? "The lab is reading your evidence. This can take a minute…"
            : answering
              ? "Send my answers"
              : party === "claimant"
                ? "Send my complaint"
                : "Send my defence"}
        </button>
        <p className="mt-3 text-xs text-slate-500">
          {answering
            ? "Once sent, you cannot change your answers."
            : party === "claimant"
            ? "Once sent, you cannot change it. The other side will see your statement and evidence."
            : "Once sent, you cannot change it. The person who raised the case sees your side after the decision."} By sending, you agree to our{" "}
          <a href="/terms#dispute-lab" className="underline">Dispute Lab terms</a>.
        </p>
      </div>
    </form>
  );
}
