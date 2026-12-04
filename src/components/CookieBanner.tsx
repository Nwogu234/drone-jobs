"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ADS_ENABLED,
  CONSENT_EVENT,
  OPEN_SETTINGS_EVENT,
  captureAdClick,
  loadGoogleAds,
  readConsent,
  saveConsent,
  type ConsentChoice,
} from "@/lib/ad-tracking";

/**
 * Asks once before any advertising cookie is set. Accept and Reject are the
 * same size and one click each, as the ICO expects. Only shown when Google Ads
 * tracking is switched on (NEXT_PUBLIC_GOOGLE_ADS_ID).
 */
export default function CookieBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!ADS_ENABLED) return;
    captureAdClick();
    const choice = readConsent();
    if (choice === "accepted") loadGoogleAds();
    if (!choice) setOpen(true);
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, reopen);
  }, []);

  if (!ADS_ENABLED || !open) return null;

  function choose(choice: ConsentChoice) {
    saveConsent(choice);
    if (choice === "accepted") {
      loadGoogleAds();
    } else {
      // Rejecting (or withdrawing): remove any Google Ads cookies already set.
      for (const name of document.cookie.split(";").map((c) => c.split("=")[0].trim())) {
        if (name.startsWith("_gcl")) document.cookie = `${name}=; Max-Age=0; path=/; domain=.${location.hostname}`;
      }
    }
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: choice }));
    setOpen(false);
  }

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Cookie choice"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-2xl border border-slate-700 bg-slate-900/95 p-4 text-sm text-slate-200 shadow-2xl backdrop-blur sm:inset-x-auto sm:right-4"
    >
      <p>
        Can we use a Google Ads cookie to see which of our ads bring in job requests? It does not show you ads elsewhere. See our{" "}
        <Link href="/privacy#cookies" className="text-brand-300 underline">
          cookie details
        </Link>
        .
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => choose("rejected")}
          className="tap rounded-xl border border-slate-600 px-4 py-2 font-semibold text-slate-100 hover:border-slate-400"
        >
          Reject
        </button>
        <button
          type="button"
          onClick={() => choose("accepted")}
          className="tap rounded-xl border border-slate-600 px-4 py-2 font-semibold text-slate-100 hover:border-slate-400"
        >
          Accept
        </button>
      </div>
    </div>
  );
}

/** Footer link that reopens the banner so a visitor can change their mind. */
export function CookieSettingsLink({ className }: { className?: string }) {
  if (!ADS_ENABLED) return null;
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT))}>
      Cookie settings
    </button>
  );
}
