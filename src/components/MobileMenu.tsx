"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { quoteHref } from "@/components/QuoteLink";
import { HOME_SECTIONS } from "@/config/home";

const LINKS = [
  ...HOME_SECTIONS.map((section) => ({ href: `/#${section.id}`, label: section.label, match: "" })),
  { href: "/account", label: "My quotes", match: "/account" },
  { href: "/#quote", label: "Post a brief free", match: "" },
];

/** Phone navigation: one menu button, a full-width panel with 48px rows. */
export default function MobileMenu() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      {open && (
        <nav
          id="mobile-menu"
          aria-label="Main"
          className="absolute inset-x-0 top-16 z-50 border-b border-slate-800 bg-slate-950 px-4 pb-3 shadow-2xl shadow-black/60"
        >
          <ul>
            {LINKS.map((link) => {
              const current = link.match !== "" && pathname === link.match;
              return (
                <li key={link.href} className="border-t border-slate-800/80">
                  <Link
                    href={link.href === "/#quote" ? quoteHref(pathname) : link.href}
                    onClick={(event) => {
                      // A page with its own quote form keeps its country, city and service filled in.
                      const form = link.href === "/#quote" ? document.getElementById("quote") : null;
                      if (form) {
                        event.preventDefault();
                        form.scrollIntoView({ behavior: "smooth", block: "start" });
                        history.replaceState(null, "", "#quote");
                      }
                      setOpen(false);
                    }}
                    aria-current={current ? "page" : undefined}
                    className={`flex min-h-[52px] items-center justify-between text-base font-medium ${
                      current ? "text-brand-300" : "text-slate-100"
                    }`}
                  >
                    {link.label}
                    <span aria-hidden="true" className="text-slate-500">
                      →
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="readout flex items-center gap-2 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
            <span className="dj-blink h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
            Dispatch desk open
          </p>
        </nav>
      )}
    </div>
  );
}
