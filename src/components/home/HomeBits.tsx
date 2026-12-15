"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QuoteLink from "@/components/QuoteLink";
import { useHomeCountry } from "@/components/home/HomeCountry";
import { HOME_CLAIMS } from "@/config/home";
import { MARKETS } from "@/config/markets";
import { CORE_SERVICE_LIST, SERVICE_LIST, formatPriceRange } from "@/config/services";

/** Trust strip under the hero: each line said once, here. */
export function TrustStrip() {
  const { country } = useHomeCountry();
  const items = [
    "Licensed pilots",
    "Insured for paid work",
    ...(HOME_CLAIMS.ukWide && country === "uk" ? ["UK wide"] : []),
    ...(HOME_CLAIMS.replyTime ? ["Replies often in about 30 minutes"] : []),
  ];
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm font-medium text-slate-300">
      {items.map((item) => (
        <li key={item} className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
          {item}
        </li>
      ))}
    </ul>
  );
}

/** Typical prices for the visitor's country, from the site's price guides. */
export function PriceTable() {
  const { country, otherName } = useHomeCountry();
  const market = MARKETS[country];
  if (otherName) {
    return (
      <p className="mt-4 text-base text-slate-300">
        Prices in {otherName}: quote on request.
      </p>
    );
  }
  return (
    <>
      <p className="mt-3 text-base text-slate-300">
        Typical single-site prices in {market.nameInSentence}. Your quotes will be exact.
      </p>
      <dl className="mt-5 divide-y divide-slate-800 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60">
        {CORE_SERVICE_LIST.map((service) => (
          <div key={service.slug} className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
            <dt>
              <Link href={`/services/${service.slug}`} className="text-sm font-medium text-slate-100 hover:text-brand-300 sm:text-base">
                {service.shortName}
              </Link>
            </dt>
            <dd className="shrink-0 text-right font-mono text-sm tabular-nums text-brand-200">
              {formatPriceRange(service.slug, country)}
            </dd>
          </div>
        ))}
      </dl>
      <Link href="/services" className="prose-link tap mt-3 inline-block text-sm">
        See all {SERVICE_LIST.length} services
      </Link>
    </>
  );
}

/**
 * Phone only: a "Post your brief free" bar that stays at the bottom of the screen
 * while neither the hero form nor the final call to action is in view.
 */
export function StickyPostBar() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const marks = Array.from(document.querySelectorAll("[data-hides-post-bar]"));
    if (!marks.length || !("IntersectionObserver" in window)) return;
    const visible = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      setShow(visible.size === 0);
    });
    marks.forEach((mark) => observer.observe(mark));
    return () => observer.disconnect();
  }, []);
  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-slate-950/95 p-3 backdrop-blur transition-transform duration-200 sm:hidden ${
        show ? "translate-y-0" : "pointer-events-none translate-y-full"
      }`}
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      aria-hidden={!show}
    >
      <QuoteLink className="btn-primary w-full !min-h-[52px]">Post your brief free</QuoteLink>
    </div>
  );
}

/** "Send this to someone who does": the phone's share sheet, or copy the link. */
export function ShareLink() {
  const [note, setNote] = useState<string | null>(null);
  async function share() {
    const url = window.location.origin + "/";
    try {
      if (navigator.share) {
        await navigator.share({ title: "Hire a Drone", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setNote("Link copied.");
    } catch {
      // The visitor closed the share sheet, or the clipboard is blocked: nothing to undo.
    }
  }
  return (
    <p className="text-sm text-slate-300">
      Don&apos;t need one yourself?{" "}
      <button type="button" onClick={() => void share()} className="font-medium text-brand-300 underline-offset-4 hover:underline">
        Send this to someone who does.
      </button>
      {note && (
        <span role="status" className="ml-2 text-emerald-300">
          {note}
        </span>
      )}
    </p>
  );
}
