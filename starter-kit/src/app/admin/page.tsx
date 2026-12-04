import type { Metadata } from "next";
import { ROLE_LABELS, can, getAdminSession } from "@/lib/admin-auth";
import { isEmailConfigured } from "@/lib/email";
import { indexNowKey } from "@/lib/indexnow";
import { isStripeConfigured, stripeLiveMode } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

const ERRORS: Record<string, string> = {
  invalid: "Wrong email or password.",
  locked: "Too many tries. Wait 15 minutes.",
  config: "ADMIN_PASSWORD is not set in Vercel yet.",
  unavailable: "The database is not reachable. Check the Supabase settings.",
};

/** Sign-in, then a setup checklist that shows which keys are in place. Build the project's own admin pages from here. */
export default async function AdminPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const session = await getAdminSession();
  if (!session) {
    const error = searchParams.error ? ERRORS[searchParams.error] : null;
    return (
      <section style={{ maxWidth: 420, margin: "48px auto", padding: "0 16px" }}>
        <h1>Admin sign-in</h1>
        {error && <p style={{ color: "#b91c1c" }}>{error}</p>}
        <form method="post" action="/api/admin/login" style={{ display: "grid", gap: 12 }}>
          <label>
            Email (leave empty if you are the owner)
            <input name="email" type="email" autoComplete="username" style={{ width: "100%" }} />
          </label>
          <label>
            Password
            <input name="password" type="password" required autoComplete="current-password" style={{ width: "100%" }} />
          </label>
          <button type="submit">Sign in</button>
        </form>
      </section>
    );
  }

  const checks: [string, boolean][] = [
    ["Database (Supabase) keys", Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.SUPABASE_APP_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY))],
    ["Email (Resend) key", isEmailConfigured()],
    ["Sending address (RESEND_FROM_EMAIL)", Boolean(process.env.RESEND_FROM_EMAIL)],
    ["Card payments (Stripe) key", isStripeConfigured()],
    ["Stripe webhook secret", Boolean(process.env.STRIPE_WEBHOOK_SECRET)],
    ["Private link secret (LINK_SECRET)", Boolean(process.env.LINK_SECRET && process.env.LINK_SECRET.length >= 32)],
    ["Daily jobs secret (CRON_SECRET)", Boolean(process.env.CRON_SECRET)],
    ["IndexNow key", Boolean(indexNowKey())],
    ["Google Search Console code", Boolean(process.env.GOOGLE_SITE_VERIFICATION)],
  ];

  return (
    <section style={{ maxWidth: 720, margin: "32px auto", padding: "0 16px" }}>
      <h1>Admin</h1>
      <p>
        Signed in as {session.name} ({ROLE_LABELS[session.role]}).
      </p>
      {can(session, "settings") && (
        <>
          <h2>Setup checklist</h2>
          <ul>
            {checks.map(([label, ok]) => (
              <li key={label}>
                {ok ? "✅" : "❌"} {label}
              </li>
            ))}
            <li>{stripeLiveMode() ? "💷 Stripe is in LIVE mode (real money)" : "🧪 Stripe is in test mode"}</li>
          </ul>
          <form method="post" action="/api/admin/indexnow">
            <button type="submit">Ping search engines (after each big release)</button>
          </form>
          {searchParams.indexnow && <p>IndexNow: {searchParams.indexnow}</p>}
        </>
      )}
      <form method="post" action="/api/admin/logout" style={{ marginTop: 24 }}>
        <button type="submit">Sign out</button>
      </form>
    </section>
  );
}
