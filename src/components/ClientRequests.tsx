"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ClientPapers } from "@/lib/papers";

export interface DashboardQuote {
  id: string;
  price: string;
  priceFrom: number;
  createdAt: string;
  message: string | null;
  distanceKm: number | null;
  automatic: boolean;
  pilot: {
    id: string;
    businessName: string;
    city: string;
    certification: string;
    insured: boolean;
    isPro: boolean;
    portfolioUrl: string | null;
    droneModels: string | null;
    work: { count: number; thumbs: { url: string; video: boolean }[] };
    papers: ClientPapers | null;
    email: string;
    phone: string | null;
  };
}

export interface DashboardRequest {
  id: string;
  reference: string;
  title: string;
  location: string;
  timing: string;
  sentOn: string;
  details: string | null;
  status: "open" | "hired" | "closed";
  hiredQuoteId: string | null;
  /** The client's rating of the pilot they chose, once given. */
  review: { rating: number; comment: string | null } | null;
  /** Rating the chosen pilot opens a day after choosing (worked out on the server). */
  reviewOpen: boolean;
  quotes: DashboardQuote[];
}

type SortKey = "price" | "distance" | "newest";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "price", label: "Lowest price" },
  { key: "distance", label: "Nearest" },
  { key: "newest", label: "Newest" },
];

function sorted(quotes: DashboardQuote[], key: SortKey): DashboardQuote[] {
  const list = [...quotes];
  if (key === "price") list.sort((a, b) => a.priceFrom - b.priceFrom);
  if (key === "distance") list.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
  if (key === "newest") list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return list;
}

function StatusBadge({ status, quotes }: { status: DashboardRequest["status"]; quotes: number }) {
  if (status === "hired") return <span className="badge border-emerald-500/40 bg-emerald-500/10 text-emerald-300">Pilot chosen</span>;
  if (status === "closed") return <span className="badge border-slate-700 bg-slate-800 text-slate-400">Closed</span>;
  return (
    <span className="badge border-amber-400/40 bg-amber-400/10 text-amber-300">
      {quotes === 0 ? "Waiting for quotes" : `${quotes} quote${quotes === 1 ? "" : "s"} in`}
    </span>
  );
}

async function decide(body: Record<string, string>): Promise<string | null> {
  try {
    const response = await fetch("/api/account/decision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) return data?.error ?? "That did not go through. Try again.";
    return null;
  } catch {
    return "We could not reach the server. Check your connection and try again.";
  }
}

/** Certificate and insurance details this pilot added. The client still checks them before booking. */
function PilotPapersNote({ pilotId, papers }: { pilotId: string; papers: ClientPapers }) {
  const insurance = [
    papers.insurer,
    papers.insuranceExpiresOn
      ? `until ${new Date(papers.insuranceExpiresOn).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`
      : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="mt-3 rounded-lg border border-slate-800 px-3 py-2 text-xs leading-relaxed text-slate-300">
      {papers.certificateNumber && (
        <p className="break-words">
          Operator certificate: <span className="font-semibold text-white">{papers.certificateNumber}</span>
          {papers.certificateHolder ? `, held by ${papers.certificateHolder}` : ""}
        </p>
      )}
      {(insurance || papers.proof !== "none") && (
        <p className="break-words">
          Insurance: {insurance || "proof added"}
          {papers.proof === "open" && (
            <>
              {" · "}
              <a href={`/api/account/papers/${pilotId}`} target="_blank" rel="noopener" className="prose-link">
                Open proof of insurance
              </a>
            </>
          )}
          {papers.proof === "added" && (insurance ? " · proof added, ask the pilot for a copy" : ", ask the pilot for a copy")}
        </p>
      )}
      <p className="text-slate-500">Added by the pilot, not checked by Hire a Drone.</p>
    </div>
  );
}

function RequestCard({ request }: { request: DashboardRequest }) {
  const router = useRouter();
  const [sort, setSort] = useState<SortKey>("price");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = request.status === "open";
  const quotes = sorted(request.quotes, sort);
  const lowest = request.quotes.length > 1 ? Math.min(...request.quotes.map((q) => q.priceFrom)) : null;
  const distances = request.quotes.map((q) => q.distanceKm).filter((d): d is number => d !== null);
  const nearest = request.quotes.length > 1 && distances.length > 0 ? Math.min(...distances) : null;

  async function run(body: Record<string, string>) {
    setBusy(true);
    setError(null);
    const problem = await decide({ brief_id: request.id, ...body });
    setBusy(false);
    if (problem) {
      setError(problem);
      return;
    }
    setConfirming(null);
    setClosing(false);
    router.refresh();
  }

  return (
    <article className="card overflow-hidden" aria-labelledby={`req-${request.id}`}>
      <div className="panel-head">
        <span>{request.reference}</span>
        <span className="normal-case tracking-normal text-slate-400">Sent {request.sentOn}</span>
      </div>
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={`req-${request.id}`} className="text-lg font-bold text-white sm:text-xl">
              {request.title}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {request.location} · {request.timing}
            </p>
          </div>
          <StatusBadge status={request.status} quotes={request.quotes.length} />
        </div>
        {request.details && (
          <details className="mt-3 text-sm text-slate-400">
            <summary className="tap cursor-pointer text-slate-300">What you asked for</summary>
            <p className="mt-2 whitespace-pre-line leading-relaxed">{request.details}</p>
          </details>
        )}

        {request.quotes.length === 0 ? (
          <p className="mt-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm leading-relaxed text-slate-300">
            {open
              ? "Pilots near you have your brief. Quotes usually arrive within 30 minutes in working hours, and each one shows up here and in your inbox."
              : "No quotes came in for this request."}
          </p>
        ) : (
          <>
            {request.quotes.length > 1 && (
              <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Sort quotes">
                <span className="readout-label mr-1">Compare by</span>
                {SORTS.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setSort(s.key)}
                    aria-pressed={sort === s.key}
                    className={`min-h-[40px] rounded-full border px-3 text-xs font-medium sm:min-h-0 sm:py-1 ${
                      sort === s.key
                        ? "border-brand-400 bg-brand-500/15 text-brand-200"
                        : "border-slate-700 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
            <ul className="mt-4 space-y-3">
              {quotes.map((quote) => {
                const chosen = request.hiredQuoteId === quote.id;
                const dim = request.status === "hired" && !chosen;
                return (
                  <li
                    key={quote.id}
                    className={`rounded-xl border p-4 ${
                      chosen ? "border-emerald-500/50 bg-emerald-500/5" : "border-slate-800 bg-slate-950/60"
                    } ${dim ? "opacity-60" : ""}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <div className="min-w-0">
                        <p className="font-semibold text-white">
                          {quote.pilot.businessName}
                          {quote.pilot.isPro && <span className="ml-2 text-xs text-amber-300">★ Pro</span>}
                        </p>
                        <p className="text-xs text-slate-400">
                          {quote.pilot.city}
                          {quote.distanceKm !== null
                            ? quote.distanceKm < 1
                              ? " · Under 1 km away"
                              : ` · ${quote.distanceKm} km away`
                            : ""}{" "}
                          · {quote.pilot.certification}
                          {quote.pilot.insured ? " · Insured" : " · Ask for proof of insurance"}
                        </p>
                      </div>
                      <p className="readout text-lg font-bold normal-case text-amber-300">{quote.price}</p>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {chosen && <span className="badge border-emerald-500/40 text-emerald-300">Your pilot</span>}
                      {lowest !== null && quote.priceFrom === lowest && (
                        <span className="badge border-amber-400/40 text-amber-300">Lowest price</span>
                      )}
                      {nearest !== null && quote.distanceKm === nearest && (
                        <span className="badge border-brand-400/40 text-brand-300">Nearest</span>
                      )}
                      {quote.automatic && <span className="badge border-slate-700 text-slate-400">Instant quote</span>}
                    </div>
                    {quote.message && (
                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">“{quote.message}”</p>
                    )}
                    {quote.pilot.papers && <PilotPapersNote pilotId={quote.pilot.id} papers={quote.pilot.papers} />}
                    {quote.pilot.work.count > 0 && (
                      <a
                        href={`/pilots/${quote.pilot.id}`}
                        target="_blank"
                        rel="noopener"
                        className="mt-3 block max-w-sm"
                        aria-label={`See ${quote.pilot.work.count} photos and videos by ${quote.pilot.businessName}`}
                      >
                        <span className="grid grid-cols-3 gap-1.5">
                          {quote.pilot.work.thumbs.map((thumb) => (
                            <span key={thumb.url} className="relative block aspect-[4/3] overflow-hidden rounded-md bg-slate-900">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={thumb.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                              {thumb.video && (
                                <span className="absolute inset-0 flex items-center justify-center text-white">
                                  <span className="rounded-full bg-slate-950/70 px-2 py-0.5 text-xs">▶</span>
                                </span>
                              )}
                            </span>
                          ))}
                        </span>
                        <span className="mt-1 block text-sm font-medium text-brand-300">
                          See their work ({quote.pilot.work.count}) <span aria-hidden="true">→</span>
                        </span>
                      </a>
                    )}
                    {(quote.pilot.droneModels || quote.pilot.portfolioUrl) && (
                      <p className="mt-2 text-xs text-slate-400">
                        {quote.pilot.droneModels ? `Flies: ${quote.pilot.droneModels}` : ""}
                        {quote.pilot.droneModels && quote.pilot.portfolioUrl ? " · " : ""}
                        {quote.pilot.portfolioUrl && (
                          <a href={quote.pilot.portfolioUrl} target="_blank" rel="noopener noreferrer nofollow" className="prose-link">
                            See their work
                          </a>
                        )}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-2">
                      {open && confirming !== quote.id && (
                        <button
                          type="button"
                          className="btn-primary !min-h-[44px] !py-2"
                          onClick={() => {
                            setConfirming(quote.id);
                            setClosing(false);
                            setError(null);
                          }}
                        >
                          Choose this pilot
                        </button>
                      )}
                      {!dim && (
                        <a href={`mailto:${quote.pilot.email}`} className="btn-secondary !min-h-[44px] !py-2">
                          Email
                        </a>
                      )}
                      {!dim && quote.pilot.phone && (
                        <a href={`tel:${quote.pilot.phone}`} className="btn-secondary !min-h-[44px] !py-2">
                          Call
                        </a>
                      )}
                    </div>
                    {open && confirming === quote.id && (
                      <div className="mt-3 rounded-xl border border-brand-400/40 bg-brand-500/10 p-4 text-sm text-slate-200">
                        <p>
                          Choose <span className="font-semibold text-white">{quote.pilot.businessName}</span> at{" "}
                          {quote.price}? We will tell them, so they get in touch to confirm the date and final price, and
                          let the other pilots know you have chosen.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="btn-primary !min-h-[44px] !py-2"
                            disabled={busy}
                            onClick={() => run({ action: "hire", bid_id: quote.id })}
                          >
                            {busy ? "Saving..." : "Yes, choose them"}
                          </button>
                          <button type="button" className="btn-secondary !min-h-[44px] !py-2" disabled={busy} onClick={() => setConfirming(null)}>
                            Not yet
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {error && (
          <p role="alert" className="mt-3 text-sm text-red-300">
            {error}
          </p>
        )}

        <div className="mt-4 text-sm">
          {open && !closing && (
            <button
              type="button"
              className="tap text-slate-400 underline decoration-slate-600 underline-offset-2 hover:text-slate-200"
              onClick={() => {
                setClosing(true);
                setConfirming(null);
                setError(null);
              }}
            >
              I no longer need this
            </button>
          )}
          {open && closing && (
            <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-4 text-slate-300">
              <p>Close this request? Pilots stop quoting on it, and anyone who already quoted is told.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn-secondary !min-h-[44px] !py-2" disabled={busy} onClick={() => run({ action: "close" })}>
                  {busy ? "Saving..." : "Yes, close it"}
                </button>
                <button type="button" className="btn-secondary !min-h-[44px] !py-2" disabled={busy} onClick={() => setClosing(false)}>
                  Keep it open
                </button>
              </div>
            </div>
          )}
          {request.status === "closed" && (
            <button
              type="button"
              className="tap text-brand-300 underline decoration-brand-500/40 underline-offset-2 hover:text-brand-200"
              disabled={busy}
              onClick={() => run({ action: "reopen" })}
            >
              Reopen this request
            </button>
          )}
          {request.status === "hired" && (
            <p className="text-slate-400">
              Your pilot has your details and will be in touch. Something wrong? Reply to any of our emails.
            </p>
          )}
          {request.status === "hired" && (
            <RatePilot
              briefId={request.id}
              pilotName={request.quotes.find((q) => q.id === request.hiredQuoteId)?.pilot.businessName ?? "your pilot"}
              review={request.review}
              open={request.reviewOpen}
            />
          )}
        </div>
      </div>
    </article>
  );
}

function RatePilot({
  briefId,
  pilotName,
  review,
  open,
}: {
  briefId: string;
  pilotName: string;
  review: DashboardRequest["review"];
  open: boolean;
}) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (review || sent) {
    const stars = review?.rating ?? rating;
    return (
      <p className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-slate-300">
        You rated {pilotName} <span className="text-amber-300" aria-label={`${stars} out of 5 stars`}>{"★".repeat(stars)}</span>
        {"★".repeat(5 - stars) && <span className="text-slate-600" aria-hidden="true">{"★".repeat(5 - stars)}</span>}. Thank you.
      </p>
    );
  }
  if (!open) {
    return <p className="mt-3 text-slate-400">Once the job is done, you can rate {pilotName} here.</p>;
  }

  async function send() {
    if (rating < 1) {
      setError("Tap a star first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/account/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief_id: briefId, rating, comment }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "That did not go through. Try again.");
      } else {
        setSent(true);
        router.refresh();
      }
    } catch {
      setError("We could not reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <div className="mt-3 rounded-xl border border-slate-700 bg-slate-950/60 p-4 text-slate-300">
      <p className="font-semibold text-white">How did {pilotName} do?</p>
      <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n === 1 ? "" : "s"}`}
            onClick={() => setRating(n)}
            className={`min-h-[44px] min-w-[44px] text-3xl leading-none ${n <= rating ? "text-amber-300" : "text-slate-600 hover:text-slate-400"}`}
          >
            ★
          </button>
        ))}
      </div>
      <label className="mt-2 block text-xs text-slate-400" htmlFor={`review-${briefId}`}>
        Anything to add? (optional)
      </label>
      <textarea
        id={`review-${briefId}`}
        className="input mt-1 min-h-[72px]"
        maxLength={1000}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {error}
        </p>
      )}
      <button type="button" className="btn-primary mt-3 !min-h-[44px] !py-2" disabled={busy} onClick={send}>
        {busy ? "Sending..." : "Send rating"}
      </button>
    </div>
  );
}

export default function ClientRequests({ requests }: { requests: DashboardRequest[] }) {
  return (
    <div className="space-y-6">
      {requests.map((request) => (
        <RequestCard key={request.id} request={request} />
      ))}
    </div>
  );
}
