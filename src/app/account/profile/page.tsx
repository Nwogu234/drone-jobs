import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AccountTabs, { CLIENT_TABS } from "@/components/AccountTabs";
import ClientProfileForm from "@/components/ClientProfileForm";
import { SUPPORT_EMAIL } from "@/lib/account-settings";
import { currentClient, type ClientAccount } from "@/lib/client-accounts";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  title: "My profile",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export default async function ClientProfilePage() {
  let me: ClientAccount | null = null;
  try {
    me = await currentClient(getServiceClient());
  } catch {
    me = null;
  }
  if (!me) redirect("/account");

  return (
    <div className="container-page py-8 lg:py-14">
      <p className="eyebrow">My account</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">My profile</h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-300">
        Your contact details. Pilots only see them after you choose them for a job.
      </p>
      <AccountTabs tabs={CLIENT_TABS} current="profile" />

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <ClientProfileForm name={me.name ?? ""} phone={me.phone ?? ""} />
        <aside className="space-y-4">
          <div className="card p-5 text-sm leading-relaxed text-slate-300">
            <p className="readout-label">Sign-in email</p>
            <p className="mt-2 break-all font-semibold text-white">{me.email}</p>
            <p className="mt-2 text-slate-400">
              Your requests and quotes are kept under this email. To move them to a new one, email{" "}
              <a className="prose-link" href={`mailto:${SUPPORT_EMAIL}?subject=Change%20my%20email`}>
                {SUPPORT_EMAIL}
              </a>{" "}
              from this address and tell us the new one.
            </p>
          </div>
          <div className="card p-5 text-sm leading-relaxed text-slate-300">
            <p className="readout-label">Member since</p>
            <p className="mt-2 font-semibold text-white">{longDate(me.created_at)}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
