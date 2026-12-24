import { type AdminSession, ROLE_LABELS, can } from "@/lib/admin-auth";

type Section = "dispatch" | "radar" | "domains" | "handbook" | "team" | "agents" | "assistant" | "activity" | "found-jobs";

/** Top bar shared by every admin page: the pages this role may open, and sign out. */
export default function AdminNav({
  session,
  current,
  title,
}: {
  session: AdminSession;
  current: Section;
  title: string;
}) {
  const links: { key: Section; href: string; label: string }[] = [];
  if (can(session, "dispatch")) links.push({ key: "dispatch", href: "/admin", label: "Dispatch" });
  links.push({ key: "radar", href: "/admin/radar", label: "Job Radar" });
  if (can(session, "foundJobs")) links.push({ key: "found-jobs", href: "/admin/found-jobs", label: "Found jobs" });
  if (can(session, "domains")) links.push({ key: "domains", href: "/admin/domains", label: "Sending domains" });
  links.push({ key: "handbook", href: "/admin/handbook", label: "Handbook" });
  if (can(session, "assistant")) links.push({ key: "assistant", href: "/admin/assistant", label: "Ask the manager" });
  if (can(session, "agents")) links.push({ key: "agents", href: "/admin/agents", label: "AI agents" });
  if (can(session, "activity")) links.push({ key: "activity", href: "/admin/activity", label: "Activity log" });
  if (can(session, "team")) links.push({ key: "team", href: "/admin/team", label: "Team" });

  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow">
          {ROLE_LABELS[session.role]}
          {session.role !== "lord" ? ` · ${session.name}` : ""}
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white">{title}</h1>
      </div>
      <nav className="flex flex-wrap items-center gap-2" aria-label="Admin">
        {links.map((link) => (
          <a
            key={link.key}
            href={link.href}
            aria-current={link.key === current ? "page" : undefined}
            className={`btn-secondary !px-4 !py-2 ${link.key === current ? "!border-brand-500 !text-white" : ""}`}
          >
            {link.label}
          </a>
        ))}
        <form method="post" action="/api/admin/logout">
          <button type="submit" className="btn-secondary !px-4 !py-2">
            Sign out
          </button>
        </form>
      </nav>
    </div>
  );
}
