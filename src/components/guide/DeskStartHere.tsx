"use client";

import { useEffect, useState } from "react";
import SiteTour, { TourButton, type TourStep } from "@/components/guide/SiteTour";

/**
 * "Start here" list at the top of the pilot desk. Each line comes from the
 * pilot's real account, so a new pilot sees what is done and what is next.
 */

interface DeskStartHereProps {
  alertsOn: boolean;
  whatsappOn: boolean;
  autoBidsOn: boolean;
  hasQuoted: boolean;
  credits: number;
  /** Credits the smallest job costs to quote. */
  cheapestQuote: number;
  /** At least one photo or video in the pilot's portfolio. */
  hasWork: boolean;
  /** Optional extras that make the profile look finished, in the order to suggest them. */
  profileParts: { label: string; done: boolean; href: string }[];
  className?: string;
}

const DESK_TOUR: TourStep[] = [
  {
    target: '[data-guide="desk-start"]',
    title: "Your start-here list",
    body: "Ticks fill in as you go. Work down it once and you are ready for your first job.",
  },
  {
    target: '[data-guide="desk-alerts"]',
    title: "How jobs reach you",
    body: "Each new job near you arrives by email, and by WhatsApp or phone notification if you switch those on. Faster alerts win more jobs: only 5 pilots quote per job.",
  },
  {
    target: '[data-guide="desk-credits"]',
    title: "Credits pay for quotes",
    body: "Seeing a job is free. Sending a quote spends a few credits. Your free welcome credits are here, and you can top up when they run low.",
  },
  {
    target: '[data-guide="desk-bids"]',
    title: "Automatic bids (optional)",
    body: "Switch on a service and set your usual price. Your quote then reaches the client the moment they send a matching job, before anyone replying by hand.",
  },
  {
    target: '[data-guide="desk-history"]',
    title: "Your quotes",
    body: "Every quote you send shows here with its job reference. The client contacts you directly to agree the final price.",
  },
];

/** Parts every pilot gave at sign-up: base and range, licence, services. */
const SIGN_UP_PARTS = 3;

const BOOKMARK_KEY = "dj-desk-bookmarked";

function Row({
  done,
  title,
  body,
  href,
  action,
}: {
  done: boolean;
  title: string;
  body: React.ReactNode;
  href?: string;
  action?: string;
}) {
  return (
    <li className="flex gap-3 py-3">
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-sm ${
          done ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-300" : "border-slate-600 text-slate-500"
        }`}
      >
        {done ? "✓" : ""}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`font-semibold ${done ? "text-slate-300" : "text-white"}`}>
          <span className="sr-only">{done ? "Done: " : "To do: "}</span>
          {title}
        </p>
        <p className="mt-0.5 text-sm leading-relaxed text-slate-400">{body}</p>
      </div>
      {href && action && !done && (
        <a href={href} className="tap shrink-0 self-center text-sm font-medium text-amber-300 hover:text-amber-200">
          {action} <span aria-hidden="true">→</span>
        </a>
      )}
    </li>
  );
}

export default function DeskStartHere({
  alertsOn,
  whatsappOn,
  autoBidsOn,
  hasQuoted,
  credits,
  cheapestQuote,
  hasWork,
  profileParts,
  className = "",
}: DeskStartHereProps) {
  const [bookmarked, setBookmarked] = useState(false);

  useEffect(() => {
    try {
      setBookmarked(window.localStorage.getItem(BOOKMARK_KEY) === "1");
    } catch {
      // Storage can be unavailable in private windows.
    }
  }, []);

  function markBookmarked() {
    setBookmarked(true);
    try {
      window.localStorage.setItem(BOOKMARK_KEY, "1");
    } catch {
      // Ignore storage failures.
    }
  }

  const quotesLeft = cheapestQuote > 0 ? Math.floor(credits / cheapestQuote) : 0;
  const papersDone = profileParts.filter((p) => p.href === "#papers").every((p) => p.done);
  // The sign-up form already covers the basics, so the profile starts part done.
  const percent = Math.round(((SIGN_UP_PARTS + profileParts.filter((p) => p.done).length) / (SIGN_UP_PARTS + profileParts.length)) * 100);
  const nextPart = profileParts.find((p) => !p.done);
  const steps = [bookmarked, alertsOn, credits > 0 || hasQuoted, hasWork, papersDone, autoBidsOn, hasQuoted];
  const doneCount = steps.filter(Boolean).length;

  return (
    <section
      data-guide="desk-start"
      aria-labelledby="desk-start-title"
      className={`card overflow-hidden ${className}`}
    >
      <div className="panel-head">
        <span id="desk-start-title" className="!text-amber-300">
          Start here
        </span>
        <span className="text-slate-500">
          {doneCount} of {steps.length} done
        </span>
      </div>
      <div className="border-b border-slate-800 px-5 py-4">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <p id="profile-strength" className="font-semibold text-white">
            Your profile is {percent}% complete
          </p>
          {nextPart && (
            <a href={nextPart.href} className="tap text-right font-medium text-amber-300 hover:text-amber-200">
              Add {nextPart.label} <span aria-hidden="true">→</span>
            </a>
          )}
        </div>
        <div
          role="progressbar"
          aria-labelledby="profile-strength"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800"
        >
          <div className={`h-full ${percent === 100 ? "bg-emerald-400" : "bg-amber-400"}`} style={{ width: `${percent}%` }} />
        </div>
      </div>
      <ol className="divide-y divide-slate-800 px-5">
        <li className="flex gap-3 py-3">
          <span
            aria-hidden="true"
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-sm ${
              bookmarked ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-300" : "border-slate-600 text-slate-500"
            }`}
          >
            {bookmarked ? "✓" : ""}
          </span>
          <div className="min-w-0 flex-1">
            <p className={`font-semibold ${bookmarked ? "text-slate-300" : "text-white"}`}>
              <span className="sr-only">{bookmarked ? "Done: " : "To do: "}</span>
              Bookmark this page
            </p>
            <p className="mt-0.5 text-sm leading-relaxed text-slate-400">
              It is your private desk, with no password. On a computer press Ctrl+D (Cmd+D on a Mac). On a
              phone use Share, then Add to Home Screen.
            </p>
          </div>
          {!bookmarked && (
            <button
              type="button"
              onClick={markBookmarked}
              className="tap shrink-0 self-center text-sm font-medium text-amber-300 hover:text-amber-200"
            >
              Done
            </button>
          )}
        </li>
        <Row
          done={alertsOn}
          title={alertsOn ? "Job alerts are on" : "Turn on job alerts"}
          body={
            alertsOn
              ? whatsappOn
                ? "New jobs near you arrive by email and WhatsApp."
                : "New jobs near you arrive by email. Add WhatsApp for faster alerts."
              : "Job alerts are off, so you will not hear about new jobs near you."
          }
          href="#alerts"
          action="Alerts"
        />
        <Row
          done={credits > 0 || hasQuoted}
          title={credits > 0 ? `You have ${credits} credits` : "Top up your credits"}
          body={
            credits > 0
              ? `Seeing jobs is free. A quote costs from ${cheapestQuote} credits, so this is enough for about ${quotesLeft} quote${quotesLeft === 1 ? "" : "s"}.`
              : "You need credits to send a quote. Seeing jobs stays free."
          }
          href="#credits"
          action="Credits"
        />
        <Row
          done={hasWork}
          title={hasWork ? "Your work is on your profile" : "Show clients your work"}
          body="Add photos and a short video of past jobs. Each one is watermarked with your name and hireadrone.co, so clients see what you can do and nobody can reuse it."
          href="#portfolio"
          action="Add work"
        />
        <Row
          done={papersDone}
          title={papersDone ? "Your certificate and insurance are added" : "Add your certificate and insurance (optional)"}
          body="We tell clients to ask for these before they book. Add what you have, and it goes with every quote."
          href="#papers"
          action="Add"
        />
        <Row
          done={autoBidsOn}
          title={autoBidsOn ? "Automatic bids are on" : "Set your price for automatic bids (optional)"}
          body="Your quote reaches the client the moment they send a job that fits. Skip this if you prefer to quote by hand from each alert."
          href="#auto-bids"
          action="Set price"
        />
        <Row
          done={hasQuoted}
          title={hasQuoted ? "First quote sent" : "Quote on your first job"}
          body="When a job alert arrives, open its link and send your price. The client contacts you directly and pays you."
        />
      </ol>
      <div className="border-t border-slate-800 px-5 py-3">
        <TourButton id="desk" className="text-slate-400">
          Show me around this page
        </TourButton>
      </div>
      <SiteTour
        id="desk"
        tone="amber"
        steps={DESK_TOUR}
        offer={{
          title: "New to your pilot desk?",
          body: "A 30-second tour of how jobs reach you, what credits are for and how to quote.",
        }}
      />
    </section>
  );
}
