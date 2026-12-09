import Link from "next/link";

/** The row of tabs at the top of a pilot's or client's own pages: desk/quotes, Profile, Settings. */
export default function AccountTabs({
  tabs,
  current,
}: {
  tabs: { key: string; href: string; label: string }[];
  current: string;
}) {
  return (
    <nav aria-label="Your account" className="mt-5 flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === current ? "page" : undefined}
          className={`btn-secondary !min-h-[44px] !px-4 !py-2 text-sm ${
            tab.key === current ? "!border-brand-500 !text-white" : ""
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function pilotTabs(token: string) {
  return [
    { key: "desk", href: `/pilot/bids/${token}`, label: "Pilot desk" },
    { key: "profile", href: `/pilot/bids/${token}/profile`, label: "Profile" },
    { key: "settings", href: `/pilot/bids/${token}/settings`, label: "Settings" },
  ];
}

export const CLIENT_TABS = [
  { key: "quotes", href: "/account", label: "My quotes" },
  { key: "profile", href: "/account/profile", label: "Profile" },
  { key: "settings", href: "/account/settings", label: "Settings" },
];
