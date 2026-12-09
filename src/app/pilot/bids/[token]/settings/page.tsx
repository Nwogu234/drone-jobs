import type { Metadata } from "next";
import Link from "next/link";
import AccountTabs, { pilotTabs } from "@/components/AccountTabs";
import { ActionButton, CloseAccountRequest } from "@/components/AccountActions";
import EmailAlertsToggle from "@/components/EmailAlertsToggle";
import JobAlertsPrompt from "@/components/JobAlertsPrompt";
import PilotLinkExpired from "@/components/PilotLinkExpired";
import WhatsAppAlertsToggle from "@/components/WhatsAppAlertsToggle";
import { listingState, openAccountRequest } from "@/lib/account-settings";
import { pilotFromToken } from "@/lib/bids";
import { creditBalance } from "@/lib/credits";
import { getServiceClient } from "@/lib/supabase";
import { businessWhatsAppNumber } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  title: "Pilot settings",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export default async function PilotSettingsPage({
  params,
  searchParams,
}: {
  params: { token: string };
  searchParams?: { newlink?: string };
}) {
  let supabase;
  let pilot = null;
  try {
    supabase = getServiceClient();
    pilot = await pilotFromToken(supabase, params.token);
  } catch {
    pilot = null;
  }
  if (!pilot || !supabase) return <PilotLinkExpired />;
  const state = listingState(pilot);
  const [closure, balance] = await Promise.all([
    openAccountRequest(supabase, "pilot", pilot.id).catch(() => null),
    creditBalance(supabase, pilot.id).catch(() => 0),
  ]);
  const endpoint = "/api/pilot/settings" as const;
  const auth = { token: params.token };

  return (
    <div className="container-page py-8 lg:py-14">
      <p className="eyebrow">Pilot desk · {pilot.business_name}</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Settings</h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-300">
        How we contact you about jobs, your listing, the safety of your private link, and your data.
      </p>
      <AccountTabs tabs={pilotTabs(params.token)} current="settings" />

      {searchParams?.newlink === "1" && (
        <p role="status" className="mt-6 rounded-xl border border-emerald-400/40 bg-emerald-400/10 p-4 text-sm text-emerald-100">
          Done. This page now has a new private address and the old link has stopped working. Bookmark this page now.
        </p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="alerts-title" className="space-y-4">
          <h2 id="alerts-title" className="text-xl font-bold text-white">
            Job alerts
          </h2>
          <EmailAlertsToggle token={params.token} initialOn={!pilot.email_alerts_off_at} />
          <WhatsAppAlertsToggle
            token={params.token}
            initialOn={Boolean(pilot.whatsapp_opt_in)}
            phone={pilot.whatsapp_phone}
            businessNumber={businessWhatsAppNumber()}
          />
          <JobAlertsPrompt token={params.token} />
          <p className="text-sm text-slate-400">
            Automatic bids and your weekly limit are on your{" "}
            <Link href={`/pilot/bids/${params.token}#auto-bids`} className="prose-link">
              pilot desk
            </Link>
            .
          </p>
        </section>

        <section aria-labelledby="listing-title" className="space-y-4">
          <h2 id="listing-title" className="text-xl font-bold text-white">
            Your listing
          </h2>
          <div className="card p-5 text-sm leading-relaxed text-slate-300">
            <p className="readout-label">
              {state === "live" ? "Live" : state === "paused" ? "Paused by you" : "Hidden by our team"}
            </p>
            {state === "live" && (
              <>
                <p className="mt-2">
                  Going on holiday or fully booked? Pause your listing. Clients will not see you and you get no job
                  alerts or automatic bids until you restart it. Your credits stay safe.
                </p>
                <div className="mt-3">
                  <ActionButton
                    endpoint={endpoint}
                    body={{ ...auth, action: "pause" }}
                    label="Pause my listing"
                    confirm="Pause your listing? Clients will not see you and you will get no job alerts until you restart it."
                  />
                </div>
              </>
            )}
            {state === "paused" && (
              <>
                <p className="mt-2">
                  Paused since {pilot.listing_paused_at ? longDate(pilot.listing_paused_at) : "recently"}. Clients
                  cannot see you and you get no job alerts.
                </p>
                <div className="mt-3">
                  <ActionButton endpoint={endpoint} body={{ ...auth, action: "resume" }} label="Restart my listing" />
                </div>
              </>
            )}
            {(state === "hidden" || state === "suspended") && (
              <p className="mt-2">
                Our team has hidden your listing{state === "suspended" ? " after a dispute decision" : ""}, so you cannot
                restart it from here. Reply to any of our emails to ask about it.
              </p>
            )}
          </div>

          <div className="card p-5 text-sm leading-relaxed text-slate-300">
            <p className="readout-label">Your private link</p>
            <p className="mt-2">
              This page has no password: the link is the key. If you forwarded it by mistake, or think someone else has
              it, make a new one. The old link stops working straight away and this page moves to the new address.
            </p>
            <div className="mt-3">
              <ActionButton
                endpoint={endpoint}
                body={{ ...auth, action: "new-link" }}
                label="Make a new private link"
                busyLabel="Making a new link…"
                then="follow"
                confirm="Make a new private link? The old one stops working everywhere, including bookmarks and old emails."
              />
            </div>
          </div>
        </section>

        <section aria-labelledby="data-title" className="space-y-4 lg:col-span-2">
          <h2 id="data-title" className="text-xl font-bold text-white">
            Your data
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card p-5 text-sm leading-relaxed text-slate-300">
              <p className="readout-label">Download my data</p>
              <p className="mt-2">
                A file with everything we hold about your account: profile, quotes, credits and automatic bid settings.
              </p>
              <form method="post" action="/api/pilot/export" className="mt-3">
                <input type="hidden" name="token" value={params.token} />
                <button type="submit" className="btn-secondary !min-h-[44px] !px-4 !py-2 text-sm">
                  Download my data
                </button>
              </form>
            </div>
            <div className="card p-5 text-sm leading-relaxed text-slate-300">
              <p className="readout-label">Close my account</p>
              {closure ? (
                <>
                  <p className="mt-2 text-amber-100">
                    You asked to close your account on {longDate(closure.created_at)}. We will do it within a month and
                    email you when it is done.
                  </p>
                  <div className="mt-3">
                    <ActionButton
                      endpoint={endpoint}
                      body={{ ...auth, action: "cancel-close" }}
                      label="Keep my account after all"
                    />
                  </div>
                </>
              ) : (
                <>
                  <p className="mt-2">
                    We take your listing down, delete your photos and contact details, and stop every email. Records of
                    payments stay for 6 years because tax law says so.
                  </p>
                  <div className="mt-3">
                    <CloseAccountRequest
                      endpoint={endpoint}
                      extra={auth}
                      warning={`Closing your account cannot be undone once we have done it.${
                        balance > 0 ? ` Your ${balance} unused credits will be lost.` : ""
                      } If you only need a break, pause your listing instead.`}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
