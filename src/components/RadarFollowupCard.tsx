"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FOLLOWUP_MAX_CHECKS } from "@/config/radar";
import type { RadarLead } from "@/lib/radar/types";

function daysAgo(value: string | null): string {
  if (!value) return "";
  const hours = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 3_600_000));
  return hours < 48 ? `${hours} h ago` : `${Math.round(hours / 24)} days ago`;
}

/** A posted comment that is due a check for answers. */
export default function RadarFollowupCard({ lead, postedByName }: { lead: RadarLead; postedByName: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const link = lead.reply_url ?? lead.url;
  const checks = lead.followup_count ?? 0;

  async function act(action: "followup_none" | "followup_answered") {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/radar/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: lead.id, action }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Something went wrong.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <article className="card p-5">
      <p className="text-xs text-slate-500">
        {lead.author ?? "Someone"} · you replied {daysAgo(lead.handled_at)}
        {postedByName ? ` · posted by ${postedByName}` : ""} · check {checks + 1} of {FOLLOWUP_MAX_CHECKS}
      </p>
      {lead.title && <h3 className="mt-2 font-semibold text-white">{lead.title}</h3>}
      <p className="mt-2 line-clamp-3 text-sm text-slate-300">{lead.body}</p>
      {(lead.followup_answered ?? 0) > 0 && (
        <p className="mt-2 text-xs text-emerald-300">Answered {lead.followup_answered} time(s) so far.</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className="btn-primary !px-4 !py-2">
            {lead.reply_url ? "Open my comment" : "Open the post"}
          </a>
        )}
        <button type="button" className="btn-secondary !px-4 !py-2" disabled={busy} onClick={() => act("followup_answered")}>
          Answered a reply
        </button>
        <button type="button" className="btn-secondary !px-4 !py-2" disabled={busy} onClick={() => act("followup_none")}>
          Checked, no new replies
        </button>
      </div>
      {message && <p className="mt-3 text-sm text-red-300">{message}</p>}
    </article>
  );
}
