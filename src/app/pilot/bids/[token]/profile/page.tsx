import type { Metadata } from "next";
import Link from "next/link";
import AccountTabs, { pilotTabs } from "@/components/AccountTabs";
import PilotLinkExpired from "@/components/PilotLinkExpired";
import PilotProfileForm from "@/components/PilotProfileForm";
import { getMarket } from "@/config/markets";
import { BIO_MAX, RADIUS_OPTIONS, SUPPORT_EMAIL, listingState } from "@/lib/account-settings";
import { pilotFromToken } from "@/lib/bids";
import { profileHref } from "@/lib/pilot-links";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  title: "Your pilot profile",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PilotProfilePage({ params }: { params: { token: string } }) {
  let pilot = null;
  try {
    pilot = await pilotFromToken(getServiceClient(), params.token);
  } catch {
    pilot = null;
  }
  const market = pilot ? getMarket(pilot.country_code) : undefined;
  if (!pilot || !market) return <PilotLinkExpired />;
  const state = listingState(pilot);

  return (
    <div className="container-page py-8 lg:py-14">
      <p className="eyebrow">Pilot desk · {pilot.business_name}</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Your profile</h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-300">
        This is what clients see on your listing and in your quotes. Keep it up to date: a full profile with an
        &ldquo;about&rdquo; line and photos of your work wins more jobs.
      </p>
      <AccountTabs tabs={pilotTabs(params.token)} current="profile" />

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <PilotProfileForm
          token={params.token}
          market={{
            name: market.name,
            postalCodeLabel: market.postalCodeLabel,
            licenseLabel: market.licenseLabel,
            regulatorShort: market.regulatorShort,
            regulator: market.regulator,
            insurance: market.insurance,
            certificationLevels: market.certificationLevels,
          }}
          radiusOptions={RADIUS_OPTIONS}
          bioMax={BIO_MAX}
          bioEnabled={"bio" in pilot}
          initial={{
            business_name: pilot.business_name,
            contact_name: pilot.contact_name,
            whatsapp_phone: pilot.whatsapp_phone ?? "",
            city: pilot.city,
            postal_code: pilot.postal_code,
            travel_radius_km: pilot.travel_radius_km ?? 50,
            regulator_license_id: pilot.regulator_license_id,
            certification_level: pilot.certification_level,
            specialties: pilot.specialties ?? [],
            drone_models: pilot.drone_models ?? "",
            portfolio_url: pilot.portfolio_url ?? "",
            bio: pilot.bio ?? "",
          }}
        />

        <aside className="space-y-4">
          <div className="card p-5 text-sm leading-relaxed text-slate-300">
            <p className="readout-label">Your public listing</p>
            {state === "live" ? (
              <>
                <p className="mt-2">Live. Clients can find you on the pilot roster and your profile page.</p>
                <Link href={profileHref(pilot.id)} className="btn-secondary mt-3 !min-h-[44px]" target="_blank">
                  See my public profile
                </Link>
              </>
            ) : state === "paused" ? (
              <p className="mt-2">
                Paused by you. Clients cannot see you and you get no job alerts. Restart it in{" "}
                <Link href={`/pilot/bids/${params.token}/settings`} className="prose-link">
                  Settings
                </Link>
                .
              </p>
            ) : (
              <p className="mt-2">
                Hidden by our team{state === "suspended" ? " after a dispute decision" : ""}. Reply to any of our
                emails to ask why.
              </p>
            )}
          </div>
          <div className="card p-5 text-sm leading-relaxed text-slate-300">
            <p className="readout-label">Sign-in email</p>
            <p className="mt-2 break-all font-semibold text-white">{pilot.email}</p>
            <p className="mt-2 text-slate-400">
              Job alerts, quotes and your private link go here. To change it, email{" "}
              <a className="prose-link" href={`mailto:${SUPPORT_EMAIL}?subject=Change%20my%20pilot%20email`}>
                {SUPPORT_EMAIL}
              </a>{" "}
              from this address and tell us the new one.
            </p>
          </div>
          <div className="card p-5 text-sm leading-relaxed text-slate-300">
            <p className="readout-label">Photos and videos</p>
            <p className="mt-2">
              Add photos and a short video of your work on your{" "}
              <Link href={`/pilot/bids/${params.token}#portfolio`} className="prose-link">
                pilot desk
              </Link>
              . Pilots with photos get chosen more often.
            </p>
          </div>
          <div className="card p-5 text-sm leading-relaxed text-slate-400">
            <p className="readout-label">Changed your licence?</p>
            <p className="mt-2">
              Clients may ask to see proof of your licence and insurance before they book, so keep these details true
              and current.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
