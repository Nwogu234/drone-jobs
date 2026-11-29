"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { MARKET_CODES } from "@/config/markets";

/** Where "Get quotes" should go from this page: the country's own quote form, not always the UK one. */
export function quoteHref(pathname: string | null): string {
  const first = (pathname ?? "/").split("/")[1] ?? "";
  return (MARKET_CODES as readonly string[]).includes(first) ? `/${first}#quote` : "/#quote";
}

/**
 * A "Get quotes" link. When the page already has a quote form (for example a
 * Dubai aerial photography page), it scrolls to that form so the country,
 * city and service stay filled in.
 */
export default function QuoteLink({ className, children, onNavigate }: { className?: string; children: ReactNode; onNavigate?: () => void }) {
  const pathname = usePathname();
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    const form = document.getElementById("quote");
    if (form) {
      event.preventDefault();
      form.scrollIntoView({ behavior: "smooth", block: "start" });
      history.replaceState(null, "", "#quote");
    }
    onNavigate?.();
  }
  return (
    <Link href={quoteHref(pathname)} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
