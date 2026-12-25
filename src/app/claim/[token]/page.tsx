import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import HeroBackdrop from "@/components/HeroBackdrop";
import { getMarket } from "@/config/markets";
import { getService, urgencyLabel } from "@/config/services";
import { countryName } from "@/lib/brief-text";
import { type CallJob, jobFacts, openFoundJobs } from "@/lib/job-calls";
import { jobArea, wasInvitedToJob } from "@/lib/job-rescue";
import { getServiceClient } from "@/lib/supabase";
import type { JobBrief } from "@/lib/types";
import { SITE } from "@/config/site";
import { FOUNDER_OFFER, commissionFreeUntil, verifyJobToken } from "@/lib/outreach";
import { emailTestOf, prospectFromToken } from "@/lib/outreach-db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your draft pilot profile",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** The job this business was invited to, if the link carries a genuine one. */
async function loadJob(prospectId: string, jobParam: string | undefined): Promise<JobBrief | null> {
  const briefId = verifyJobToken(jobParam);
  if (!briefId) return null;
  try {
    const supabase = getServiceClient();
    if (!(await wasInvitedToJob(supabase, prospectId, briefId))) return null;
    const { data } = await supabase.from("job_briefs").select("*").eq("id", briefId).maybeSingle();
    return (data as JobBrief | null) ?? null;
  } catch {
    return null;
  }
}

/** The found job a jobs-first email spoke of (src/lib/email-test.ts). "closed" once it is no longer open. */
async function loadFoundJob(prospectId: string): Promise<CallJob | "closed" | null> {
  try {
    const supabase = getServiceClient();
    const test = await emailTestOf(supabase, prospectId);
    if (test?.version !== "b") return null;
    const job = (await openFoundJobs(supabase, "job")).find((j) => j.lead_id === test.lead_id);
    return job && jobFacts(job) ? job : "closed";
  } catch {
    return null;
  }
}

export default async function ClaimPage({
  params,
  searchParams,
}: {
  params: { token: string };
  searchParams?: { job?: string };
}) {
  const token = decodeURIComponent(params.token);
  const prospect = await prospectFromToken(token).catch(() => null);
  if (!prospect) notFound();
  const job = await loadJob(prospect.id, searchParams?.job);
  const jobService = job ? (job.custom_title ?? getService(job.service_slug)?.name ?? job.service_slug) : null;

  const found = job ? null : await loadFoundJob(prospect.id);
  const facts = found && found !== "closed" ? jobFacts(found) : null;

  const market = getMarket(prospect.country_code);
  const services = prospect.specialties.map((slug) => getService(slug)?.shortName ?? slug);
  const claimed = prospect.status === "claimed";
  // Sign-up needs a launch market. A draft from elsewhere can be seen and deleted, not claimed yet.
  const notOpenYet = !market && prospect.country_code ? countryName(prospect.country_code) : null;

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[28rem]" aria-hidden="true">
        <HeroBackdrop tone="amber" />
      </div>
      <div className="container-page relative max-w-3xl py-8 lg:py-14">
        <p className="eyebrow eyebrow-amber">Draft profile · not public</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          {claimed ? `${prospect.business_name} is claimed` : `We drafted a profile for ${prospect.business_name}`}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-300">
          {claimed
            ? "This profile is now a live listing. Job briefs go to the email address used to claim it."
            : `Only you can see this page. Nobody else can find this draft, and clients cannot contact you through it until you claim it. ${
                notOpenYet
                  ? `Pilot sign-up is not open in ${notOpenYet} yet. You can delete this draft and we will not contact you again.`
                  : "Claim it to go live, or delete it and we will not contact you again."
              }`}
        </p>

        {job && !claimed && (
          <section className="mt-8 rounded-2xl border border-emerald-500/40 bg-emerald-500/5 p-5">
            <p className="eyebrow">A client near you needs a pilot</p>
            <h2 className="mt-2 text-xl font-bold text-white">
              {jobService} in {jobArea(job)}
            </h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Service</dt>
                <dd className="text-slate-100">{jobService}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Area</dt>
                <dd className="text-slate-100">
                  {jobArea(job)}, {countryName(job.country_code)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Timing</dt>
                <dd className="text-slate-100">{urgencyLabel(job.urgency)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-sm text-slate-300">
              A real client asked for quotes and no pilot on Hire a Drone covers this area yet. Claim your free profile
              and the full brief, with the client&apos;s contact details, is emailed to you straight away. No fee and no
              commission: you quote and invoice the client directly.
            </p>
          </section>
        )}

        {found && (
          <section className="mt-8 rounded-2xl border border-emerald-500/40 bg-emerald-500/5 p-5">
            {found === "closed" ? (
              <>
                <h2 className="text-xl font-bold text-white">The drone request we wrote to you about has closed</h2>
                <p className="mt-2 text-sm text-slate-300">
                  {claimed
                    ? "We will email you when we find another one near you."
                    : "Claim your free profile and we will email you when we find another one near you."}
                </p>
              </>
            ) : (
              <>
                <p className="eyebrow">Found in a public post</p>
                <h2 className="mt-2 text-xl font-bold text-white">
                  {claimed && facts ? facts.need : `Someone in ${found.area} is looking for a drone pilot`}
                </h2>
                {claimed && facts ? (
                  <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                    {[
                      ["Area", found.area],
                      ["When", facts.when ?? "Not stated"],
                      ["Pay", facts.pay ?? "Not stated"],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-slate-500">{label}</dt>
                        <dd className="text-slate-100">{value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="mt-2 text-sm text-slate-300">
                    Claim your free profile and we email you {facts?.when ? "what they need and when" : "what they need"} straight away.
                  </p>
                )}
                <p className="mt-3 text-sm text-slate-400">
                  They are not our client yet and may have found someone already.
                  {claimed && " Want it? Reply to our email with your usual price for half a day and we will ask them."}
                </p>
              </>
            )}
          </section>
        )}

        <section className="card mt-8 overflow-hidden">
          <p className="panel-head">
            <span>Licence card · draft</span>
            <span className="text-slate-500">{market?.regulatorShort}</span>
          </p>
          <dl className="grid gap-x-6 gap-y-4 p-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Business</dt>
              <dd className="font-semibold text-white">{prospect.business_name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Base</dt>
              <dd className="text-slate-100">
                {[prospect.city, prospect.region].filter(Boolean).join(", ") || "Not found"} {market?.flag}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-slate-500">Services</dt>
              <dd className="text-slate-100">{services.length ? services.join(" · ") : "Not found yet"}</dd>
            </div>
            {prospect.summary && (
              <div className="sm:col-span-2">
                <dt className="text-slate-500">About</dt>
                <dd className="whitespace-pre-line text-slate-200">{prospect.summary}</dd>
              </div>
            )}
            {prospect.website && (
              <div>
                <dt className="text-slate-500">Website</dt>
                <dd className="truncate text-slate-100">{prospect.website_domain ?? prospect.website}</dd>
              </div>
            )}
            {prospect.licence_ref && (
              <div>
                <dt className="text-slate-500">Public licence record</dt>
                <dd className="readout text-slate-100">{prospect.licence_ref}</dd>
              </div>
            )}
          </dl>
          <div className="border-t border-slate-800 px-5 py-4 text-xs text-slate-500">
            Built only from information your business published:{" "}
            {prospect.sources.length
              ? prospect.sources.map((url, i) => (
                  <span key={url}>
                    {i > 0 && ", "}
                    <span className="break-all">{url.replace(/^https?:\/\//, "")}</span>
                  </span>
                ))
              : "your website and public business registers"}
            .
          </div>
        </section>

        {!claimed && (
          <>
            {!notOpenYet && (
            <section className="mt-6 rounded-2xl border border-amber-400/40 bg-amber-400/5 p-5">
              <p className="eyebrow eyebrow-amber">Founder offer</p>
              <ul className="mt-3 space-y-2 text-sm text-slate-200">
                <li>
                  <strong className="text-white">No commission on any job for {FOUNDER_OFFER.commissionFreeYears} years</strong>{" "}
                  (until {commissionFreeUntil()}). Clients pay you directly.
                </li>
                <li>
                  <strong className="text-white">{FOUNDER_OFFER.founderCredits} free founder credits</strong> to quote on
                  your first jobs.
                </li>
                <li>Founding Pilot badge. {SITE.foundingSpotsPerCountry} spots per country.</li>
              </ul>
            </section>
            )}

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              {!notOpenYet && (
              <Link
                href={`/join?claim=${encodeURIComponent(token)}${job && searchParams?.job ? `&job=${encodeURIComponent(searchParams.job)}` : ""}#join-form`}
                className="btn-amber !min-h-[52px] flex-1"
              >
                {job ? "Claim my profile and this job" : facts ? "Claim my profile and see the job" : "Claim and finish my profile"}
              </Link>
              )}
              <form method="post" action="/api/claim/remove" className="flex-1">
                <input type="hidden" name="t" value={token} />
                <button type="submit" className="btn-secondary !min-h-[52px] w-full">
                  Delete this draft
                </button>
              </form>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              {!notOpenYet && "Claiming takes 2 minutes: check the details, add your licence number and confirm your insurance. "}
              Deleting removes everything we hold about your business, except a do-not-contact note so we never email
              you again.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
