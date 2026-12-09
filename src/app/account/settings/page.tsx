import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AccountTabs, { CLIENT_TABS } from "@/components/AccountTabs";
import { ActionButton, CloseAccountRequest, EmailChoice } from "@/components/AccountActions";
import ClientSignOut from "@/components/ClientSignOut";
import { openAccountRequest } from "@/lib/account-settings";
import { currentClient, type ClientAccount } from "@/lib/client-accounts";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export default async function ClientSettingsPage() {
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
  if (!me || !supabase) redirect("/account");
  const closure = await openAccountRequest(supabase, "client", me.id).catch(() => null);
  const choicesReady = "quote_emails_off_at" in me;
  const endpoint = "/api/account/settings" as const;

  return (
    <div className="container-page py-8 lg:py-14">
      <p className="eyebrow">My account</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Settings</h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-300">
        Which emails you get, where you are signed in, and your data.
      </p>
      <AccountTabs tabs={CLIENT_TABS} current="settings" />

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="emails-title" className="card p-5">
          <h2 id="emails-title" className="readout-label">
            Emails
          </h2>
          {choicesReady ? (
            <div className="mt-2 divide-y divide-slate-800">
              <EmailChoice
                endpoint={endpoint}
                name="quotes"
                title="Each new quote"
                onText="On. We email you every quote the moment a pilot sends it."
                offText="Off. Quotes still arrive on your My quotes page; check it yourself."
                initialOn={!me.quote_emails_off_at}
              />
              <EmailChoice
                endpoint={endpoint}
                name="reminders"
                title="Reminders"
                onText="On. A nudge if you have quotes but have not chosen yet, and a request to rate your pilot."
                offText="Off. No reminders."
                initialOn={!me.reminder_emails_off_at}
              />
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-400">Email choices switch on shortly.</p>
          )}
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            You always get sign-in links you ask for and the confirmation when you send a new request.
          </p>
        </section>

        <section aria-labelledby="signin-title" className="card p-5 text-sm leading-relaxed text-slate-300">
          <h2 id="signin-title" className="readout-label">
            Signing in
          </h2>
          <p className="mt-2">
            You sign in with links we email you, so there is no password to forget. You stay signed in on this device
            for 60 days.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <ActionButton
              endpoint={endpoint}
              body={{ action: "signout-all" }}
              label="Sign out on every device"
              busyLabel="Signing out…"
              then={{ href: "/account" }}
              confirm="Sign out on every phone and computer, including this one?"
            />
            <ClientSignOut />
          </div>
        </section>

        <section aria-labelledby="data-title" className="card p-5 text-sm leading-relaxed text-slate-300">
          <h2 id="data-title" className="readout-label">
            Download my data
          </h2>
          <p className="mt-2">A file with your account details, every request you sent and every quote you got.</p>
          <form method="post" action="/api/account/export" className="mt-3">
            <button type="submit" className="btn-secondary !min-h-[44px] !px-4 !py-2 text-sm">
              Download my data
            </button>
          </form>
        </section>

        <section aria-labelledby="close-title" className="card p-5 text-sm leading-relaxed text-slate-300">
          <h2 id="close-title" className="readout-label">
            Close my account
          </h2>
          {closure ? (
            <>
              <p className="mt-2 text-amber-100">
                You asked to close your account on {longDate(closure.created_at)}. We will do it within a month and
                email you when it is done.
              </p>
              <div className="mt-3">
                <ActionButton endpoint={endpoint} body={{ action: "cancel-close" }} label="Keep my account after all" />
              </div>
            </>
          ) : (
            <>
              <p className="mt-2">
                We delete your account and remove your name, email, phone and site address from every request you sent.
              </p>
              <div className="mt-3">
                <CloseAccountRequest
                  endpoint={endpoint}
                  warning="Closing your account cannot be undone once we have done it. Your requests and quotes will no longer show anywhere."
                />
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
