"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import LicencePreview from "@/components/LicencePreview";
import { MARKET_LIST, MARKETS, type MarketCode } from "@/config/markets";
import { COUNTRY_RULES } from "@/config/regulations";
import { COUNTRY_BUSINESS_GUIDE_SLUGS } from "@/config/business-guide-slugs";
import { SERVICE_LIST, type ServiceSlug } from "@/config/services";

/** Our business WhatsApp number, digits only, if set. */
const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");

const RADIUS_OPTIONS = [15, 25, 50, 75, 100, 150, 250, 500];

/** Details from a pre-built profile, when a pilot arrives from a claim link. */
export interface ClaimPrefill {
  token: string;
  /** Signed job reference when they were invited to a specific job. */
  jobToken?: string;
  businessName: string;
  email: string;
  city: string;
  specialties: ServiceSlug[];
  portfolioUrl: string;
}

export default function JoinForm({
  initialCountry = "uk",
  claim,
  referralCode,
}: {
  initialCountry?: MarketCode;
  claim?: ClaimPrefill;
  /** Invite code from /join?ref=, so the pilot who invited them earns credits. */
  referralCode?: string;
}) {
  const router = useRouter();
  const [country, setCountry] = useState<MarketCode>(initialCountry);
  const market = MARKETS[country];

  const [businessName, setBusinessName] = useState(claim?.businessName ?? "");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState(claim?.email ?? "");
  const [whatsapp, setWhatsapp] = useState("");
  // Unticked by default: a pre-ticked box is not valid consent under UK GDPR and PECR.
  const [whatsappAlerts, setWhatsappAlerts] = useState(false);
  const [whatsappTips, setWhatsappTips] = useState(false);
  const [city, setCity] = useState(claim?.city ?? "");
  const [postalCode, setPostalCode] = useState("");
  const [radius, setRadius] = useState(50);
  const [licenseId, setLicenseId] = useState("");
  const [certification, setCertification] = useState("");
  const [insured, setInsured] = useState(false);
  const [specialties, setSpecialties] = useState<ServiceSlug[]>(claim?.specialties ?? []);
  const [droneModels, setDroneModels] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState(claim?.portfolioUrl ?? "");
  const [website, setWebsite] = useState("");
  const [trainee, setTrainee] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // On a phone the long form is replaced by a short result, so bring that result into view.
  const resultRef = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState<{
    located?: string;
    credits?: number;
    whatsappOptIn?: boolean;
  } | null>(null);

  function changeCountry(code: MarketCode) {
    setCountry(code);
    // Keep the URL in step so the rest of the page (the Pro price, in local money) follows the country.
    const params = new URLSearchParams(window.location.search);
    params.set("country", code);
    router.replace(`/join?${params.toString()}`, { scroll: false });
    // Certification options are market specific, so clear the old choice.
    setCertification("");
    setError(null);
  }

  function toggleSpecialty(slug: ServiceSlug) {
    setSpecialties((current) =>
      current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!certification) {
      setError("Choose your certification level.");
      return;
    }
    if (specialties.length === 0) {
      setError("Choose at least one service you offer.");
      return;
    }
    if (!insured) {
      setError(`Confirm that you hold ${market.insurance}.`);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/pilots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country_code: country,
          business_name: businessName,
          contact_name: contactName,
          email,
          whatsapp_phone: whatsapp,
          whatsapp_opt_in: Boolean(whatsapp.trim()) && whatsappAlerts,
          whatsapp_tips: Boolean(whatsapp.trim()) && whatsappAlerts && whatsappTips,
          city,
          postal_code: postalCode,
          travel_radius_km: radius,
          regulator_license_id: licenseId,
          certification_level: certification,
          has_commercial_insurance: insured,
          specialties,
          drone_models: droneModels,
          portfolio_url: portfolioUrl,
          website,
          claim_token: claim?.token,
          job_token: claim?.jobToken,
          ref: referralCode,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string; located?: string; credits?: number; whatsappOptIn?: boolean }
        | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "That did not go through. Try again.");
        return;
      }
      setDone({
        located: data.located,
        credits: data.credits,
        whatsappOptIn: data.whatsappOptIn,
      });
    } catch {
      setError("We could not reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const licenceCard = (status: string, className: string) => (
    <LicencePreview
      flag={market.flag}
      regulatorShort={market.regulatorShort}
      status={status}
      businessName={businessName}
      base={city}
      tier={certification}
      rangeKm={radius}
      insured={insured}
      services={SERVICE_LIST.filter((s) => specialties.includes(s.slug)).map((s) => s.shortName)}
      className={className}
    />
  );

  useEffect(() => {
    if (!done || !resultRef.current) return;
    resultRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    resultRef.current.focus({ preventScroll: true });
  }, [done]);

  if (done) {
    return (
      <div ref={resultRef} tabIndex={-1} className="card scroll-mt-24 p-6 outline-none sm:p-8">
        <p className="readout-label !text-emerald-300">Listing live</p>
        <h2 className="mt-1 text-2xl font-bold text-white">You are cleared for briefs.</h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          <strong className="text-white">{businessName}</strong> is now a Founding Pilot in{" "}
          {market.nameInSentence}, covering {radius} km around {city}
          {done.located ? ` (located at ${done.located})` : ""}. New jobs near you will be emailed
          to <span className="text-white">{email}</span>
          {done.whatsappOptIn ? " and sent to your WhatsApp" : ""}.
        </p>
        {claim && (
          <p className="mt-3 text-sm leading-relaxed text-amber-200">
            Profile claimed. Your founder offer is on your account: no commission on any job for 5
            years, plus your free founder credits.
            {claim.jobToken ? " The job you were invited to is on its way to your inbox now." : ""}
          </p>
        )}
        {Boolean(done.credits) && (
          <p className="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">
            <strong>{done.credits} free credits</strong> are in your account, enough to quote on your
            first jobs.
          </p>
        )}
        {done.whatsappOptIn && WHATSAPP_NUMBER && (
          <a
            href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hi, this is ${businessName}. Please send me new drone jobs.`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-100"
          >
            <span>
              <strong className="block text-white">Save our WhatsApp number</strong>
              Say hi so job alerts land in a chat you know, not a stranger&apos;s.
            </span>
            <span className="btn shrink-0 !bg-emerald-500 !px-4 !py-2 text-slate-950">Open WhatsApp</span>
          </a>
        )}
        {licenceCard("Issued", "mt-5")}
        <div className="mt-5 rounded-xl border border-brand-500/40 bg-brand-500/10 p-4">
          <p className="text-sm font-semibold text-white">Check your inbox for your pilot desk</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-300">
            We have emailed your private pilot desk link to <span className="text-white">{email}</span>. Open it to
            turn on instant job alerts and set up automatic bids, so clients see your quote the moment they send a
            matching brief. Bookmark it once it arrives.
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/pilots" className="btn-secondary">
            See the pilot directory
          </Link>
          <Link href="#pro" className="btn-secondary">
            About Pro Verified
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form id="join-form" onSubmit={handleSubmit} className="card scroll-mt-6 space-y-6 p-5 sm:scroll-mt-24 sm:p-7">
      <div>
        <p className="readout-label mb-3 !text-amber-300">01 · Operator</p>
        <label htmlFor="join-country" className="label">
          Country you operate in
        </label>
        <select
          id="join-country"
          className="input"
          value={country}
          onChange={(e) => changeCountry(e.target.value as MarketCode)}
        >
          {MARKET_LIST.map((m) => (
            <option key={m.code} value={m.code}>
              {m.flag} {m.name}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-xs text-slate-500">
          Regulator: {market.regulator}. Insurance: {market.insurance}.
        </p>
        {!claim && (
          <fieldset className="mt-4">
            <legend className="label">Are you licensed to fly drones for money in {market.name}?</legend>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={!trainee}
                onClick={() => setTrainee(false)}
                className={`tap rounded-lg border px-3 py-2.5 text-sm font-semibold ${
                  !trainee ? "border-amber-400 bg-amber-400/10 text-amber-200" : "border-slate-700 text-slate-300"
                }`}
              >
                Yes, I&apos;m licensed
              </button>
              <button
                type="button"
                aria-pressed={trainee}
                onClick={() => setTrainee(true)}
                className={`tap rounded-lg border px-3 py-2.5 text-sm font-semibold ${
                  trainee ? "border-amber-400 bg-amber-400/10 text-amber-200" : "border-slate-700 text-slate-300"
                }`}
              >
                Not yet (trainee)
              </button>
            </div>
          </fieldset>
        )}
        {!claim && !trainee && (
          <p className="mt-2 text-xs text-slate-400">
            Licensed in another country? That licence usually does not cover paid work in {market.nameInSentence}.{" "}
            <Link href={`/${country}/drone-regulations#foreign-licence`} className="text-brand-300 underline">
              What visiting pilots need in {market.name}
            </Link>
          </p>
        )}
      </div>

      {trainee ? (
        <TraineeRoute country={country} />
      ) : (
      <>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="join-business" className="label">
            Business name
          </label>
          <input
            id="join-business"
            className="input"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            required
            minLength={2}
            maxLength={120}
            autoComplete="organization"
          />
        </div>
        <div>
          <label htmlFor="join-contact" className="label">
            Your name
          </label>
          <input
            id="join-contact"
            className="input"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
          />
        </div>
        <div>
          <label htmlFor="join-email" className="label">
            Email for job alerts
          </label>
          <input
            id="join-email"
            type="email"
            inputMode="email"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            maxLength={254}
            autoComplete="email"
          />
        </div>
        <div>
          <label htmlFor="join-whatsapp" className="label">
            WhatsApp number <span className="text-slate-500">(for urgent leads)</span>
          </label>
          <input
            id="join-whatsapp"
            type="tel"
            inputMode="tel"
            className="input"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder={market.phonePlaceholder}
            maxLength={40}
            autoComplete="tel"
          />
          {whatsapp.trim() && (
            <label className="mt-2 flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-slate-300">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-500"
                checked={whatsappAlerts}
                onChange={(e) => setWhatsappAlerts(e.target.checked)}
              />
              <span>
                Send me new jobs near me on WhatsApp, with a link to quote. Reply STOP any time to
                turn them off.
              </span>
            </label>
          )}
          {whatsapp.trim() && whatsappAlerts && (
            <label className="mt-2 flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-slate-300">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-500"
                checked={whatsappTips}
                onChange={(e) => setWhatsappTips(e.target.checked)}
              />
              <span>
                Also send me tips and offers from Hire a Drone on WhatsApp to help me win more jobs, at
                most one a week. Optional. Reply STOP TIPS any time.
              </span>
            </label>
          )}
        </div>
      </div>

      <p className="readout-label !-mb-3 border-t border-dashed border-slate-800 pt-5 !text-amber-300">
        02 · Base and range
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="join-city" className="label">
            Base city
          </label>
          <input
            id="join-city"
            className="input"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder={`e.g. ${market.cities[0].name}`}
            list="join-city-options"
            required
            minLength={2}
            maxLength={100}
            autoComplete="address-level2"
          />
          <datalist id="join-city-options">
            {market.cities.map((c) => (
              <option key={c.slug} value={c.name} />
            ))}
          </datalist>
        </div>
        <div>
          <label htmlFor="join-postal" className="label">
            {market.postalCodeLabel}
          </label>
          <input
            id="join-postal"
            className="input"
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
            placeholder={market.postalCodePlaceholder}
            required
            minLength={2}
            maxLength={40}
            autoComplete="postal-code"
          />
        </div>
        <div>
          <label htmlFor="join-radius" className="label">
            Travel radius
          </label>
          <select
            id="join-radius"
            className="input"
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
          >
            {RADIUS_OPTIONS.map((km) => (
              <option key={km} value={km}>
                Up to {km} km
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="readout-label !-mb-3 border-t border-dashed border-slate-800 pt-5 !text-amber-300">
        03 · Licence
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="join-license" className="label">
            {market.licenseLabel}
          </label>
          <input
            id="join-license"
            className="input"
            value={licenseId}
            onChange={(e) => setLicenseId(e.target.value)}
            placeholder={market.licensePlaceholder}
            required
            minLength={3}
            maxLength={80}
          />
        </div>
        <div>
          <label htmlFor="join-cert" className="label">
            {market.regulatorShort} certification level
          </label>
          <select
            id="join-cert"
            className="input"
            value={certification}
            onChange={(e) => setCertification(e.target.value)}
            required
          >
            <option value="">Select your certification</option>
            {market.certificationLevels.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="readout-label !-mb-3 border-t border-dashed border-slate-800 pt-5 !text-amber-300">
        04 · Services and gear
      </p>
      <fieldset>
        <legend className="label">Services you offer</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {SERVICE_LIST.map((service) => {
            const checked = specialties.includes(service.slug);
            return (
              <label
                key={service.slug}
                className={`flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition sm:items-start ${
                  checked
                    ? "border-brand-400 bg-brand-500/10 text-white"
                    : "border-slate-700 bg-slate-950/40 text-slate-300 hover:border-slate-500"
                }`}
              >
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-cyan-400"
                  checked={checked}
                  onChange={() => toggleSpecialty(service.slug)}
                />
                <span>{service.name}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="join-drones" className="label">
            Drones and sensors <span className="text-slate-500">(optional)</span>
          </label>
          <input
            id="join-drones"
            className="input"
            value={droneModels}
            onChange={(e) => setDroneModels(e.target.value)}
            placeholder="e.g. DJI Mavic 3 Enterprise, Matrice 350 RTK + L2"
            maxLength={300}
          />
        </div>
        <div>
          <label htmlFor="join-portfolio" className="label">
            Portfolio or website <span className="text-slate-500">(optional)</span>
          </label>
          <input
            id="join-portfolio"
            className="input"
            value={portfolioUrl}
            onChange={(e) => setPortfolioUrl(e.target.value)}
            placeholder="https://"
            maxLength={300}
            inputMode="url"
            autoComplete="url"
          />
        </div>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-700 bg-slate-950/40 p-4 text-sm text-slate-200">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-cyan-400"
          checked={insured}
          onChange={(e) => setInsured(e.target.checked)}
        />
        <span>
          I hold current <strong className="text-white">{market.insurance}</strong> insurance and
          valid <strong className="text-white">{market.regulator}</strong> credentials, and can
          show proof to clients on request.
        </span>
      </label>

      {/* The listing as clients will see it, filling in as the pilot answers. */}
      {licenceCard("Preview", "")}

      {/* Honeypot field, hidden from real visitors. */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="join-website">Website</label>
        <input
          id="join-website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-300">
          Free listing. 0% commission. Clients pay you directly. By joining you agree to our{" "}
          <Link href="/terms#pilots" className="underline">Terms</Link>, including the licence and insurance promises, and our{" "}
          <Link href="/privacy" className="underline">Privacy Policy</Link>.
        </p>
        <button type="submit" className="btn-amber !px-6" disabled={submitting}>
          {submitting ? "Locating your base..." : "Claim my Founding Pilot spot"}
        </button>
      </div>
      </>
      )}
    </form>
  );
}

/** Shown instead of the listing form to pilots who are not licensed yet. */
function TraineeRoute({ country }: { country: MarketCode }) {
  const market = MARKETS[country];
  const cert = COUNTRY_RULES[country].certification;
  return (
    <div className="space-y-4 border-t border-dashed border-slate-800 pt-5">
      <p className="readout-label !text-amber-300">Trainee route · {market.name}</p>
      <p className="text-sm leading-relaxed text-slate-300">
        No problem. You need the right paperwork before you can take paid jobs, so here is how to get it in{" "}
        {market.nameInSentence}. {cert.time}
      </p>
      <ol className="space-y-2 text-sm text-slate-200">
        {cert.steps.map((step, i) => (
          <li key={step.title} className="flex gap-3">
            <span className="font-mono text-amber-300">{i + 1}.</span>
            {step.title}
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link href={`/${country}/drone-regulations#get-certified`} className="btn-amber">
          Full licence guide for {market.name} →
        </Link>
        <Link
          href={`/guides/${COUNTRY_BUSINESS_GUIDE_SLUGS[country]}`}
          className="btn-secondary"
        >
          Drone business blueprint
        </Link>
      </div>
      <p className="text-xs text-slate-500">
        Come back and claim your free listing as soon as you have your {market.licenseLabel}.
      </p>
    </div>
  );
}
