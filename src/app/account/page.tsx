import type { Metadata } from "next";
import Link from "next/link";
import { REVIEW_OPENS_AFTER_HOURS } from "@/config/credits";
import { reviewsForBriefs } from "@/lib/risk-free";
import AccountTabs, { CLIENT_TABS } from "@/components/AccountTabs";
import ClientRequests, { type DashboardRequest } from "@/components/ClientRequests";
import ClientSignIn from "@/components/ClientSignIn";
import ClientSignOut from "@/components/ClientSignOut";
import ClientWelcome from "@/components/ClientWelcome";
import QuoteLink from "@/components/QuoteLink";
import { urgencyLabel } from "@/config/services";
import { formatBidPrice } from "@/lib/bids";
import { briefReference, briefServiceLabel, countryName } from "@/lib/brief-text";
import { currentClient, loadClientDashboard, type ClientAccount } from "@/lib/client-accounts";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  title: "My quotes",
  description: "See your drone job requests and compare the quotes pilots sent you.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const LINK_PROBLEMS: Record<string, string> = {
  expired: "That sign-in link has expired or was already replaced. Enter your email and we will send a fresh one.",
  busy: "Too many tries from this connection. Wait a few minutes, then open the link again.",
  error: "We could not sign you in just now. Try the link again in a minute, or ask for a new one below.",
};

function SignInPage({ email, problem }: { email: string; problem?: string }) {
  return (
    <div className="container-page py-10 lg:py-16">
      <div className="mx-auto max-w-xl">
        <p className="eyebrow">For clients</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">My quotes</h1>
        <p className="mt-3 text-base leading-relaxed text-slate-300">
          Every job you send us and every quote pilots send back, side by side in one place. Choose your pilot with
          one tap. Your free account is made the first time you sign in.
        </p>
        {problem && (
          <p role="alert" className="mt-5 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100">
            {problem}
          </p>
        )}
        <ClientSignIn defaultEmail={email} />
        <p className="mt-6 text-sm text-slate-400">
          Not asked for quotes yet?{" "}
          <QuoteLink className="prose-link">Send your first brief</QuoteLink>. It takes a minute and is free.
        </p>
        <p className="mt-2 text-sm text-slate-400">
          Are you a pilot?{" "}
          <Link href="/pilot/bids" className="prose-link">
            Go to your pilot desk
          </Link>
          .
        </p>
      </div>
    </div>
  );
}

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams?: { email?: string; link?: string; welcome?: string };
}) {
  const supabase = (() => {
    try {
      return getServiceClient();
    } catch {
      return null;
    }
  })();
  let me: ClientAccount | null = null;
  try {
    me = supabase ? await currentClient(supabase) : null;
  } catch {
    me = null;
  }
  const email = typeof searchParams?.email === "string" ? searchParams.email.slice(0, 254) : "";
  if (!me || !supabase) {
    const problem = searchParams?.link ? LINK_PROBLEMS[searchParams.link] : undefined;
    return <SignInPage email={email} problem={problem} />;
  }

  let requests: DashboardRequest[] = [];
  let loadFailed = false;
  try {
    const { briefs, quotes } = await loadClientDashboard(supabase, me.email);
    const reviews = await reviewsForBriefs(
      supabase,
      briefs.filter((b) => b.client_status === "hired").map((b) => b.id),
    );
    requests = briefs.map((brief) => ({
      id: brief.id,
      reference: briefReference(brief.id),
      title: briefServiceLabel(brief),
      location: `${brief.job_location_query}, ${countryName(brief.country_code)}`,
      timing: urgencyLabel(brief.urgency),
      sentOn: dateLabel(brief.created_at),
      details: brief.project_details,
      status: brief.client_status ?? "open",
      hiredQuoteId: brief.hired_bid_id,
      review: reviews.get(brief.id) ?? null,
      reviewOpen:
        brief.client_status === "hired" &&
        (!brief.client_decided_at ||
          Date.parse(brief.client_decided_at) + REVIEW_OPENS_AFTER_HOURS * 60 * 60 * 1000 <= Date.now()),
      quotes: (quotes.get(brief.id) ?? []).map((q) => ({
        id: q.id,
        price: formatBidPrice(q.priceFrom, q.priceTo, brief.country_code),
        priceFrom: q.priceFrom,
        createdAt: q.createdAt,
        message: q.message,
        distanceKm: q.distanceKm,
        automatic: q.automatic,
        pilot: q.pilot,
      })),
    }));
  } catch (error) {
    console.error("[account] could not load dashboard", error);
    loadFailed = true;
  }

  const firstName = (me.name ?? "").trim().split(/\s+/)[0];
  const quoteCount = requests.reduce((n, r) => n + r.quotes.length, 0);
  const waiting = requests.filter((r) => r.status === "open" && r.quotes.length > 0).length;

  return (
    <div className="container-page py-8 lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">My quotes</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            {firstName ? `Hi ${firstName}` : "Your quotes"}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Signed in as {me.email} · <ClientSignOut />
          </p>
        </div>
        <QuoteLink className="btn-primary">Get quotes for another job</QuoteLink>
      </div>
      <AccountTabs tabs={CLIENT_TABS} current="quotes" />

      {searchParams?.welcome === "1" && (
        <div className="mt-8">
          <ClientWelcome name={me.name ?? ""} phone={me.phone ?? ""} email={me.email} />
        </div>
      )}

      {!loadFailed && requests.length > 0 && (
        <dl className="mt-8 grid grid-cols-3 gap-3">
          {[
            { label: "Requests", value: requests.length },
            { label: "Quotes in", value: quoteCount },
            { label: "To decide", value: waiting },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 sm:p-4">
              <dt className="readout-label">{stat.label}</dt>
              <dd className="readout mt-1 text-2xl font-bold text-white">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-8">
        {loadFailed ? (
          <p role="alert" className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100">
            We could not load your requests just now. Refresh the page in a minute.
          </p>
        ) : requests.length === 0 ? (
          <div className="card p-6 text-sm leading-relaxed text-slate-300">
            <p>No job requests with this email yet.</p>
            <QuoteLink className="btn-primary mt-4">Send your first brief</QuoteLink>
          </div>
        ) : (
          <ClientRequests requests={requests} />
        )}
      </div>

      <p className="mt-10 max-w-2xl text-xs leading-relaxed text-slate-500">
        Free for clients. You agree the final price with your chosen pilot and pay them directly. Before you book, ask
        for their licence and proof of insurance. A problem with a job?{" "}
        <Link href="/dispute-lab" className="prose-link">
          Open a case in the Dispute Lab
        </Link>
        .
      </p>
    </div>
  );
}
