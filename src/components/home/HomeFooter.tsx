import Link from "next/link";
import { LEGAL } from "@/config/legal";
import { SITE } from "@/config/site";

/** Shared line under every footer: estimates, and who checks pilots' papers. */
export const FOOTER_CHECK_NOTE =
  "Price guides are estimates. Pro Verified pilots have their licence and insurance checked by our team. For other pilots, ask to see both before the flight.";

const LINKS = [
  { href: "/#how", label: "How it works" },
  { href: "/#services", label: "Services" },
  { href: "/#faq", label: "FAQ" },
  { href: "/join", label: "For pilots" },
  { href: `mailto:${LEGAL.contactEmail}`, label: "Contact" },
];

/** The home page footer: one line of links, then the legal line. */
export default function HomeFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-slate-800 bg-slate-950 pb-24 sm:pb-0">
      <div className="container-page flex flex-col gap-4 py-8 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-semibold text-white">
          {SITE.name}, <span className="font-normal text-slate-400">hireadrone.co</span>
        </p>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-x-6 text-sm sm:flex sm:gap-6">
            {LINKS.map((link) => (
              <li key={link.label}>
                <Link href={link.href} className="tap text-slate-300 hover:text-brand-300">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-slate-800/80">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {SITE.legalName} ·{" "}
            <Link href="/terms" className="hover:text-slate-300">
              Terms
            </Link>{" "}
            ·{" "}
            <Link href="/privacy" className="hover:text-slate-300">
              Privacy and cookies
            </Link>
          </p>
          <p className="sm:max-w-md sm:text-right">{FOOTER_CHECK_NOTE}</p>
        </div>
      </div>
    </footer>
  );
}
