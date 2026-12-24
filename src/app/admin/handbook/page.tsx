import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import HandbookBody from "@/components/HandbookBody";
import { can, getAdminSession } from "@/lib/admin-auth";
import {
  type HandbookEntry,
  type HandbookKind,
  KIND_LABELS,
  STARTER_AUTHOR,
  STARTER_ENTRIES,
  anchorFor,
  isManagerEntry,
} from "@/lib/handbook";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Worker handbook",
  robots: { index: false, follow: false },
};

const KINDS: HandbookKind[] = ["task", "rule", "guide"];

const MESSAGES: Record<string, string> = {
  saved: "Saved. Everyone sees the change straight away.",
  added: "Added to the handbook.",
  deleted: "Removed from the handbook.",
};

const ERRORS: Record<string, string> = {
  fields: "Give the entry a title and pick what kind it is.",
  save: "Could not save that. Check the handbook tables are set up in Supabase (supabase/handbook-and-followups.sql).",
  form: "Something went wrong with that form. Try again.",
  "image-type": "Screenshots must be PNG, JPG, WebP or GIF.",
  "image-size": "That screenshot is over 2 MB. Crop it or take a smaller one.",
};

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
}

function starterRows(): HandbookEntry[] {
  return STARTER_ENTRIES.map(({ aliases: _aliases, ...entry }, i) => ({
    ...entry,
    id: `starter-${i}`,
    updated_at: new Date().toISOString(),
    updated_by: null,
  }));
}

/**
 * Starter entries nobody has edited yet (still saved by the starter author) are kept in step with
 * the text in src/lib/handbook.ts, so improvements to the starter handbook reach the live one.
 * Entries a person edited, added or removed are left alone.
 */
async function refreshStarterRows(rows: HandbookEntry[]): Promise<HandbookEntry[]> {
  const supabase = getServiceClient();
  const fields = ["kind", "title", "how_often", "summary", "body", "sort_order"] as const;
  const result = [...rows];
  for (const { aliases = [], ...starter } of STARTER_ENTRIES) {
    const index = result.findIndex(
      (row) => row.updated_by === STARTER_AUTHOR && (row.title === starter.title || aliases.includes(row.title)),
    );
    if (index === -1) continue;
    const row = result[index];
    if (fields.every((key) => (row[key] ?? null) === (starter[key] ?? null))) continue;
    const { error } = await supabase
      .from("handbook_entries")
      .update({ ...starter, updated_at: new Date().toISOString() })
      .eq("id", row.id)
      .eq("updated_by", STARTER_AUTHOR);
    if (!error) result[index] = { ...row, ...starter };
  }
  return addNewStarterEntries(result);
}

/**
 * Starter entries added to the code after the handbook was first filled are added once.
 * public.handbook_seeded remembers which ones were added, so an entry a manager removed stays removed.
 */
async function addNewStarterEntries(rows: HandbookEntry[]): Promise<HandbookEntry[]> {
  const supabase = getServiceClient();
  const seeded = await supabase.from("handbook_seeded").select("title");
  if (seeded.error) return rows.sort((a, b) => a.sort_order - b.sort_order);
  const known = new Set<string>((seeded.data ?? []).map((r: { title: string }) => r.title));
  const present = new Set(rows.map((r) => r.title));
  const result = [...rows];
  const remember: string[] = [];
  for (const { aliases = [], ...starter } of STARTER_ENTRIES) {
    const names = [starter.title, ...aliases];
    if (names.some((n) => known.has(n))) continue;
    remember.push(starter.title);
    if (names.some((n) => present.has(n))) continue;
    const { data } = await supabase
      .from("handbook_entries")
      .insert({ ...starter, updated_by: STARTER_AUTHOR })
      .select("*")
      .single();
    if (data) result.push(data as HandbookEntry);
  }
  if (remember.length) await supabase.from("handbook_seeded").insert(remember.map((title) => ({ title })));
  return result.sort((a, b) => a.sort_order - b.sort_order);
}

async function loadEntries(): Promise<{ entries: HandbookEntry[]; error: string | null }> {
  try {
    const supabase = getServiceClient();
    const first = await supabase.from("handbook_entries").select("*").order("sort_order").order("created_at");
    if (first.error) return { entries: starterRows(), error: first.error.message };
    const rows = (first.data ?? []) as HandbookEntry[];
    if (rows.length > 0) return { entries: await refreshStarterRows(rows), error: null };

    // Empty table: add the starter entries so managers can edit them.
    // (Use the inserted rows: a second identical read in the same render would return the cached empty one.)
    const { data, error } = await supabase
      .from("handbook_entries")
      .insert(STARTER_ENTRIES.map(({ aliases: _aliases, ...entry }) => ({ ...entry, updated_by: STARTER_AUTHOR })))
      .select("*");
    if (error || !data) return { entries: starterRows(), error: error?.message ?? "Could not add the starter handbook." };
    await supabase.from("handbook_seeded").insert(STARTER_ENTRIES.map((entry) => ({ title: entry.title })));
    return { entries: (data as HandbookEntry[]).sort((a, b) => a.sort_order - b.sort_order), error: null };
  } catch (error) {
    return { entries: starterRows(), error: error instanceof Error ? error.message : "Could not load the handbook." };
  }
}

function EntryForm({ entry, kind }: { entry?: HandbookEntry; kind?: HandbookKind }) {
  const current = entry?.kind ?? kind ?? "task";
  const prefix = entry ? `edit-${entry.id}` : `new-${current}`;
  return (
    <form method="post" action="/api/admin/handbook" encType="multipart/form-data" className="mt-4 space-y-3">
      <input type="hidden" name="action" value="save" />
      {entry && <input type="hidden" name="id" value={entry.id} />}
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_6rem]">
        <div>
          <label htmlFor={`${prefix}-title`} className="label">
            Title
          </label>
          <input id={`${prefix}-title`} name="title" className="input" required maxLength={140} defaultValue={entry?.title} />
        </div>
        <div>
          <label htmlFor={`${prefix}-kind`} className="label">
            Kind
          </label>
          <select id={`${prefix}-kind`} name="kind" className="input" defaultValue={current}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k].single}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${prefix}-order`} className="label">
            Order
          </label>
          <input
            id={`${prefix}-order`}
            name="sort_order"
            type="number"
            min={0}
            max={9999}
            className="input"
            defaultValue={entry?.sort_order ?? 100}
          />
        </div>
      </div>
      <div>
        <label htmlFor={`${prefix}-often`} className="label">
          How often (jobs only)
        </label>
        <input
          id={`${prefix}-often`}
          name="how_often"
          className="input"
          maxLength={140}
          placeholder="e.g. Every working day"
          defaultValue={entry?.how_often ?? ""}
        />
      </div>
      <div>
        <label htmlFor={`${prefix}-summary`} className="label">
          One-line summary
        </label>
        <input id={`${prefix}-summary`} name="summary" className="input" maxLength={400} defaultValue={entry?.summary ?? ""} />
      </div>
      <div>
        <label htmlFor={`${prefix}-body`} className="label">
          Instructions
        </label>
        <textarea
          id={`${prefix}-body`}
          name="body"
          rows={entry ? 12 : 8}
          className="input font-mono text-xs"
          defaultValue={entry?.body ?? ""}
        />
        <p className="mt-1 text-xs text-slate-500">
          Start a line with <code>1.</code> for steps, <code>-</code> for bullets, <code>&gt;</code> for an example and{" "}
          <code>##</code> for a heading. Wrap words in <code>**</code> to make them bold. Links starting https:// work.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${prefix}-image`} className="label">
            Add a screenshot (optional)
          </label>
          <input
            id={`${prefix}-image`}
            name="image"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="block w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-slate-100"
          />
        </div>
        <div>
          <label htmlFor={`${prefix}-caption`} className="label">
            Screenshot caption
          </label>
          <input id={`${prefix}-caption`} name="image_caption" className="input" maxLength={140} placeholder="What it shows" />
        </div>
      </div>
      <button type="submit" className="btn-primary !px-4 !py-2">
        {entry ? "Save changes" : "Add to handbook"}
      </button>
    </form>
  );
}

export default async function HandbookPage({
  searchParams,
}: {
  searchParams?: { done?: string; error?: string };
}) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  const editor = can(session, "editHandbook");
  const { entries: allEntries, error: loadError } = await loadEntries();
  // Manager jobs are for Lord and Management only.
  const showManager = can(session, "managerHandbook");
  const entries = showManager ? allEntries : allEntries.filter((e) => !isManagerEntry(e));
  const sections: { id: string; kind: HandbookKind; label: string; intro: string; list: HandbookEntry[] }[] = [
    ...KINDS.map((kind) => ({
      id: kind,
      kind,
      label: KIND_LABELS[kind].plural,
      intro: KIND_LABELS[kind].intro,
      list: entries.filter((e) => e.kind === kind && !isManagerEntry(e)),
    })),
    ...(showManager
      ? [
          {
            id: "manager",
            kind: "task" as HandbookKind,
            label: "Manager jobs",
            intro: `Only Lord and Management admins see these. To add one, make a job whose title starts with "Manager: ".`,
            list: entries.filter(isManagerEntry),
          },
        ]
      : []),
  ];
  const message = searchParams?.done ? MESSAGES[searchParams.done] : undefined;
  const error = searchParams?.error ? ERRORS[searchParams.error] : undefined;
  const live = !loadError;

  return (
    <div className="container-page py-10">
      <AdminNav session={session} current="handbook" title="Worker handbook" />
      <p className="mt-3 max-w-3xl text-sm text-slate-400">
        Everything a worker needs: the jobs we pay for, the rules, and step-by-step guides.
        {editor
          ? " You can edit any entry or add new ones as we find more work that only a person can do."
          : " If something here is unclear, ask your manager."}
      </p>

      {message && (
        <p role="status" className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          {message}
        </p>
      )}
      {(error || (loadError && editor)) && (
        <p role="alert" className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error ??
            `Showing the starter handbook because the handbook table could not be read (${loadError}). Run supabase/handbook-and-followups.sql in Supabase to make it editable.`}
        </p>
      )}

      <nav aria-label="Handbook contents" className="card mt-6 grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-4">
        {sections.map((section) => (
          <div key={section.id}>
            <a href={`#${section.id}`} className="text-sm font-semibold text-white hover:text-brand-200">
              {section.label}
            </a>
            <ul className="mt-2 space-y-1 text-sm">
              {section.list.map((e) => (
                  <li key={e.id}>
                    <a href={`#entry-${live ? e.id : anchorFor(e.title)}`} className="text-slate-400 hover:text-brand-200">
                      {e.title}
                    </a>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </nav>

      {sections.map(({ id, label, intro, list }) => {
        return (
          <section key={id} id={id} className="mt-12 scroll-mt-6">
            <h2 className="section-title">{label}</h2>
            <p className="mt-1 max-w-3xl text-sm text-slate-400">{intro}</p>
            <div className="mt-5 space-y-5">
              {list.map((entry) => (
                <article
                  key={entry.id}
                  id={`entry-${live ? entry.id : anchorFor(entry.title)}`}
                  className="card scroll-mt-6 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold text-white">{entry.title}</h3>
                      {entry.how_often && (
                        <p className="mt-1">
                          <span className="badge border-brand-500/40 bg-brand-500/10 text-brand-200">{entry.how_often}</span>
                        </p>
                      )}
                      {entry.summary && <p className="mt-2 text-sm text-slate-400">{entry.summary}</p>}
                    </div>
                  </div>
                  <div className="mt-4">
                    <HandbookBody source={entry.body} />
                  </div>
                  {editor && live && (
                    <details className="mt-5 border-t border-slate-800 pt-4">
                      <summary className="cursor-pointer text-sm font-semibold text-brand-300">Edit this entry</summary>
                      <EntryForm entry={entry} />
                      <form method="post" action="/api/admin/handbook" className="mt-3">
                        <input type="hidden" name="action" value="delete" />
                        <input type="hidden" name="id" value={entry.id} />
                        <button type="submit" className="btn-secondary !px-3 !py-2 !text-red-300">
                          Remove this entry
                        </button>
                      </form>
                      <p className="mt-2 text-xs text-slate-500">
                        Last changed {formatDate(entry.updated_at)}
                        {entry.updated_by ? ` by ${entry.updated_by}` : ""}
                      </p>
                    </details>
                  )}
                </article>
              ))}
              {list.length === 0 && <p className="card p-6 text-sm text-slate-400">Nothing here yet.</p>}
            </div>
          </section>
        );
      })}

      {editor && live && (
        <section className="card mt-12 p-5">
          <h2 className="text-lg font-semibold text-white">Add a new job, rule or guide</h2>
          <p className="mt-1 text-sm text-slate-400">
            Found more work only a person can do? Add it as a job, then add a guide that shows how.
          </p>
          <EntryForm />
        </section>
      )}
    </div>
  );
}
