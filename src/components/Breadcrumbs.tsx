import Link from "next/link";
import type { Crumb } from "@/lib/seo";

/**
 * Breadcrumb trail. The last crumb is the current page and is not a link.
 * `variant="phone"` gives each link a 44px tap target.
 */
export default function Breadcrumbs({
  crumbs,
  variant = "desktop",
  className = "",
}: {
  crumbs: Crumb[];
  variant?: "desktop" | "phone";
  className?: string;
}) {
  const base =
    variant === "phone"
      ? "text-sm text-slate-400 [&_a]:inline-flex [&_a]:min-h-[44px] [&_a]:items-center [&_a]:text-brand-300"
      : "readout text-[11px] text-slate-400";
  return (
    <nav aria-label="Breadcrumb" className={`${base} ${className}`}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={crumb.path} className="flex items-center gap-1.5">
              {index > 0 && <span aria-hidden="true">/</span>}
              {last ? (
                <span className="text-slate-200">{crumb.name}</span>
              ) : (
                <Link href={crumb.path} className="hover:text-brand-300">
                  {crumb.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
