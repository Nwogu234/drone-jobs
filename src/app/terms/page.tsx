import type { Metadata } from "next";
import Link from "next/link";
import { ContactBlock, LegalShell, Section } from "@/components/LegalPage";
import {
  CREDIT_PACKS,
  FOUNDING_WELCOME_CREDITS,
  JOB_CREDIT_EXPIRY_MONTHS,
  MARKET_PRICING,
  PRO_MONTHLY_CREDITS,
  REFERRAL_CREDITS,
  REFERRAL_REWARDS_PER_30_DAYS,
  REFERRAL_WELCOME_BONUS,
  EARNED_CREDIT_EXPIRY_DAYS,
  REFUND_AFTER_DAYS,
  REFUNDS_PER_30_DAYS,
  REVIEW_REWARD_CREDITS,
  REVIEW_REWARDS_PER_30_DAYS,
  WELCOME_CREDITS,
} from "@/config/credits";
import { DISPUTE_RULES } from "@/config/disputes";
import { LEGAL, operatorLine } from "@/config/legal";
import { SITE } from "@/config/site";

const uk = MARKET_PRICING.uk;

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description: `The terms for clients and drone pilots using ${SITE.name}: how the marketplace works, credits, Pro, the Dispute Lab and the case gallery.`,
  alternates: { canonical: "/terms" },
};

const SECTIONS = [
  { id: "who-we-are", title: "Who we are" },
  { id: "what-we-do", title: "What we do and do not do" },
  { id: "accounts", title: "Using the site, accounts and our team" },
  { id: "clients", title: "Clients" },
  { id: "pilots", title: "Pilots" },
  { id: "profiles", title: "Pre-built and claimed profiles" },
  { id: "credits", title: "Pilot credits" },
  { id: "pro", title: "Pro membership" },
  { id: "no-commission", title: "No commission offer" },
  { id: "job-for-credits", title: "Job for credits" },
  { id: "bids-alerts", title: "Automatic bids and job alerts" },
  { id: "dispute-lab", title: "The Dispute Lab" },
  { id: "case-gallery", title: "The public case gallery" },
  { id: "conduct", title: "Rules of conduct, suspension and closure" },
  { id: "content", title: "Your content" },
  { id: "liability", title: "Our liability" },
  { id: "law", title: "Changes, complaints and the law" },
];

export default function TermsPage() {
  const name = SITE.name;
  let n = 0;
  const next = () => (n += 1);
  return (
    <LegalShell
      eyebrow="Terms"
      title="Terms and Conditions"
      toc={SECTIONS}
      intro={
        <>
          <p>
            These terms apply to everyone who uses {name} ({SITE.url.replace(/^https?:\/\//, "")}): clients who post jobs and drone
            pilots who list their services. By posting a job, creating or claiming a pilot profile, buying credits or membership,
            or raising or answering a dispute, you agree to them. Please read them with our{" "}
            <Link href="/privacy" className="text-brand-300 underline">Privacy Policy</Link>.
          </p>
          <p>
            In short: we introduce clients to independent drone pilots. The job is agreed between the client and the pilot, not with
            us. Pilots promise they are licensed and insured. We help sort out disputes fairly, but we are not a court.
          </p>
        </>
      }
    >
      <Section id="who-we-are" n={next()} title="Who we are">
        <p>{operatorLine(name)}. &quot;We&quot;, &quot;us&quot; and &quot;our&quot; mean {name}. &quot;You&quot; means anyone using the site.</p>
        <ContactBlock />
      </Section>

      <Section id="what-we-do" n={next()} title="What we do and do not do">
        <p>
          {name} is an online marketplace that introduces people and businesses who need drone work (<strong>clients</strong>) to
          independent drone pilots and drone businesses (<strong>pilots</strong>).
        </p>
        <ul>
          <li>
            <strong>We are not a party to any job.</strong> The contract for a job is between the client and the pilot. The pilot,
            not us, is responsible for doing the work, its quality, safety and legality. The client, not us, is responsible for paying
            the pilot.
          </li>
          <li>
            <strong>Pilots are not our employees, workers or agents.</strong> They are independent businesses who set their own prices
            and decide which jobs to take.
          </li>
          <li>
            <strong>We do not hold or handle payments for jobs</strong>, except where a pilot chooses Job for credits (section 10), when
            we receive the client&apos;s payment only as the pilot&apos;s payment agent.
          </li>
          <li>
            We check what pilots tell us where we reasonably can, but we do not guarantee any pilot, their licence, insurance or work.
            Clients should check credentials before booking (see section 4).
          </li>
        </ul>
      </Section>

      <Section id="accounts" n={next()} title="Using the site, accounts and our team">
        <ul>
          <li>You must be 18 or over and give true, up-to-date information.</li>
          <li>
            Private links we email you (for example to a pilot&apos;s bid settings or a dispute) work like a password. Keep them to yourself.
            Tell us straight away if you think someone else has one.
          </li>
          <li>
            Our team includes people with different levels of access (for example owner, managers and assistants). They only see what they
            need for their role and must keep your information confidential.
          </li>
          <li>We may change, pause or stop any part of the site. We will try to give notice of big changes that affect paid features.</li>
        </ul>
      </Section>

      <Section id="clients" n={next()} title="Clients">
        <ul>
          <li>Posting a job is free. Describe the job, location and timing honestly. Do not post fake jobs or jobs only to collect quotes for resale.</li>
          <li>
            When you post a job we send the job details (not your contact details) to pilots near the site. Your name, email and phone go only to the pilots who send you a quote. Pilots may contact you about that job only.
          </li>
          <li>
            Before booking, ask the pilot for their licence or operator details from the aviation regulator where the work happens (in the
            UK, the Civil Aviation Authority) and proof of insurance, and agree the price, deliverables and dates in writing.
          </li>
          <li>
            <strong>If you are a consumer</strong> (booking for yourself, not a business), you have legal rights against the pilot, for example
            under the Consumer Rights Act 2015: the work must be done with reasonable care and skill. Nothing in these terms takes those rights away.
          </li>
        </ul>
      </Section>

      <Section id="pilots" n={next()} title="Pilots">
        <p>Every time you list, quote or take a job through {name}, you promise that:</p>
        <ul>
          <li>
            you hold, and will keep, every registration, licence, certificate and permission the law requires for the flight (in the UK,
            for example, a CAA Operator ID, Flyer ID and the right competency certificate such as an A2 CofC or GVC, and any operational
            authorisation the flight needs);
          </li>
          <li>you hold valid insurance for commercial drone work, including third-party liability insurance, and will show it to a client on request;</li>
          <li>you will fly safely and lawfully, respect airspace, privacy and data protection rules, and get any landowner permissions you need;</li>
          <li>the information on your profile is true, and you will update it if anything changes;</li>
          <li>you act as an independent business and are responsible for your own tax, National Insurance and VAT;</li>
          <li>when you work for consumers, you will give them their legal rights, including any right to cancel.</li>
        </ul>
        <p>
          We may ask for proof at any time and hide or suspend a profile while we check. If you break these promises you are responsible for
          the losses that causes, and you agree to cover claims made against us because of it.
        </p>
      </Section>

      <Section id="profiles" n={next()} title="Pre-built and claimed profiles">
        <ul>
          <li>
            To help clients find pilots, we may create a basic <strong>unclaimed profile</strong> for a drone business from publicly
            available business information (such as its name, website, area and services). Unclaimed profiles are clearly marked as not
            yet claimed and are not an endorsement.
          </li>
          <li>
            The business can <strong>claim</strong> its profile, correct it, or ask us to remove it at any time by contacting us. We will
            remove it promptly.
          </li>
          <li>When you claim a profile you confirm you are authorised to act for that business, and these terms apply to you as a pilot.</li>
        </ul>
      </Section>

      <Section id="credits" n={next()} title="Pilot credits">
        <ul>
          <li>
            Pilots can see the basics of a job for free. <strong>Sending a quote costs credits</strong>, which also unlocks the
            client&apos;s contact details. The number of credits for each job is shown before you quote.
          </li>
          <li>
            Credit packs in the UK: <strong>{CREDIT_PACKS[0].credits} credits for £{uk.packs[0]}</strong>,{" "}
            <strong>{CREDIT_PACKS[1].credits} for £{uk.packs[1]}</strong> and <strong>{CREDIT_PACKS[2].credits} for £{uk.packs[2]}</strong>{" "}
            (prices include any VAT we must charge). Other countries pay the local price shown before you pay. New pilots receive{" "}
            {WELCOME_CREDITS} free welcome credits, and Founding Pilots (the first places in each country) {FOUNDING_WELCOME_CREDITS}.
          </li>
          <li>
            <strong>Credits you buy, welcome and Founding credits, and Pro monthly credits never expire</strong>, and unused Pro credits
            carry over from month to month for as long as your account is open. Credits earned through Job for credits or a free job
            expire {JOB_CREDIT_EXPIRY_MONTHS} months after they are added, and credits given back or earned from a review or an
            invite expire {EARNED_CREDIT_EXPIRY_DAYS} days after they are added, and we email you before they do. We always spend the credits
            that expire soonest first.
          </li>
          <li>
            <strong>Low-risk quoting:</strong> if the client has not hired any pilot {REFUND_AFTER_DAYS} days after you quoted, we
            automatically give you back half the credits you spent on that quote (rounded up), up to {REFUNDS_PER_30_DAYS} refunds per pilot
            in any 30 days. If the client chooses a pilot, credits spent on that job stay spent, including for the pilots who were not chosen.
            If the client chooses you after your quote was part-refunded, we take those credits back. Credits given back expire {EARNED_CREDIT_EXPIRY_DAYS} days after
            they are added. This applies to quotes sent from 4 December 2026.
          </li>
          <li>
            <strong>Earned credits:</strong> when the client who chose you rates you 4 or 5 stars, you earn {REVIEW_REWARD_CREDITS} credits (at
            most {REVIEW_REWARDS_PER_30_DAYS} times in any 30 days). When a pilot joins with your invite link and makes their first payment,
            you earn {REFERRAL_CREDITS} credits and they get {REFERRAL_WELCOME_BONUS} extra (at most {REFERRAL_REWARDS_PER_30_DAYS} invite
            rewards in any 30 days). Earned credits expire {EARNED_CREDIT_EXPIRY_DAYS} days after they are added. Reviews from yourself,
            your own accounts or anyone acting for you, and invites to yourself, do not earn credits; if we find them we remove the credits
            and may close the accounts involved.
          </li>
          <li>
            Credits have no cash value. You cannot withdraw, sell or transfer them, and they are not refunded when an account is closed for
            breaking these terms.
          </li>
          <li>
            <strong>Fake or invalid leads:</strong> if a job you quoted on turns out to be fake, a duplicate or impossible to reach, tell us
            within 14 days and we will return the credits you spent if we agree.
          </li>
          <li>
            <strong>Cancelling a purchase:</strong> if you buy as a consumer you can cancel within 14 days and get a refund for credits you
            have not used. You agree that credits are available straight away, so once you use credits that right ends for them. Businesses
            buying credits do not have this right, but we will consider refund requests fairly.
          </li>
          <li>Payments are taken by our payment provider, Stripe. We never see your full card details.</li>
        </ul>
      </Section>

      <Section id="pro" n={next()} title="Pro membership">
        <ul>
          <li>
            Pro costs <strong>£{uk.proMonthly} a month</strong> (or the local price shown), billed monthly until you cancel. It includes{" "}
            {PRO_MONTHLY_CREDITS} credits each paid month and the other benefits listed when you join.
          </li>
          <li>
            Cancel any time. Pro then runs until the end of the month you have paid for, with no further charge. We do not refund part months,
            except where the law requires.
          </li>
          <li>Consumers can cancel within 14 days of first joining for a refund, less the value of anything already used.</li>
          <li>We will give at least 30 days&apos; notice of a price change, and you can cancel before it applies.</li>
        </ul>
      </Section>

      <Section id="no-commission" n={next()} title="No commission offer">
        <p>
          Pilots who join or claim their profile while the offer is running pay <strong>no commission on jobs for 5 years</strong> from the
          date they join or claim. This covers commission on the price of jobs only. It does not include credits, Pro or other paid features,
          and it ends early if the account is closed for breaking these terms.
        </p>
      </Section>

      <Section id="job-for-credits" n={next()} title="Job for credits">
        <p>Where we offer it, a pilot can choose to be paid for a job in credits instead of money.</p>
        <ul>
          <li>
            The client pays the agreed job price to us. <strong>We receive it as the pilot&apos;s payment agent</strong>: once the client has
            paid us, the client has paid the pilot and owes them nothing more for that job.
          </li>
          <li>
            We then add credits to the pilot&apos;s account worth the job price <strong>plus 25%</strong>. These credits expire 4 months after
            they are added and cannot be swapped for money.
          </li>
          <li>The pilot chooses Job for credits before the job is agreed. It cannot be changed once the client has paid.</li>
          <li>The job itself is still a contract between the client and the pilot, and the pilot is responsible for the work.</li>
        </ul>
      </Section>

      <Section id="bids-alerts" n={next()} title="Automatic bids and job alerts">
        <ul>
          <li>
            Pilots can set rules so we send quotes for them automatically. <strong>An automatic quote is your quote</strong>: it is sent in
            your name, spends your credits, and you must honour it as you would a quote you sent yourself. You can change or switch off your
            rules at any time.
          </li>
          <li>
            Job alerts by email, WhatsApp or browser notifications are only sent if you have asked for them. Stop WhatsApp alerts by replying
            STOP, and browser alerts in your browser settings. We may still email you about jobs you quoted on, your account and disputes.
          </li>
        </ul>
      </Section>

      <Section id="dispute-lab" n={next()} title="The Dispute Lab">
        <ul>
          <li>
            If a job goes wrong, the client or the pilot can raise a case in the{" "}
            <Link href="/dispute-lab">Dispute Lab</Link>. Both sides may give statements and evidence.
          </li>
          <li>
            An AI system reviews the evidence and recommends a decision. <strong>A member of our team checks and approves every decision</strong>{" "}
            before it is final. No decision is made by the AI alone.
          </li>
          <li>
            A Dispute Lab decision is a platform decision about whether our standards were broken. <strong>It is not a legal ruling</strong>{" "}
            and does not stop either side from going to court. We cannot force anyone to pay or refund money, but the winning side may use our
            case report as evidence.
          </li>
          <li>
            As a remedy, we may ask a pilot to <strong>redo the work free of charge</strong>, or ask either side to pay or refund an amount.
            Refusing a reasonable remedy may lead to a strike.
          </li>
          <li>
            The other side has {DISPUTE_RULES.responseDays} days to respond. Before deciding, we (or our AI) may ask either side follow-up
            questions or for more evidence, in up to {DISPUTE_RULES.maxInfoRounds} rounds, with {DISPUTE_RULES.infoDays} days to answer each
            round. If a side does not respond or answer in time, we may decide on the evidence we have. Each case may be appealed
            once, by either side, within {DISPUTE_RULES.appealDays} days. An appeal reviews the whole case again for both sides, and
            the appeal decision is final on the platform.
          </li>
          <li>
            We may give a <strong>strike</strong> to a pilot or a client who breaks our standards. {DISPUTE_RULES.strikesToSuspend} strikes
            within {DISPUTE_RULES.strikeMonths} months suspends the account: a pilot is hidden and gets no new jobs, and a client can no longer
            post jobs. A strike removed on appeal does not count.
          </li>
          <li>Evidence is stored privately. Only the two sides of the case and our team can open it. Only upload what you have the right to share.</li>
        </ul>
      </Section>

      <Section id="case-gallery" n={next()} title="The public case gallery">
        <ul>
          <li>
            To show how disputes are handled, <strong>{name} has the exclusive right to choose any decided case</strong> and publish an
            anonymous summary of it in the <Link href="/dispute-lab/cases">public case gallery</Link>. By taking part in a dispute you agree to this.
          </li>
          <li>
            A published summary never includes names, business names, contact details, addresses, photos, videos or the original evidence.
            Our team reviews every summary before it is published.
          </li>
          <li>
            Either side may ask us to take a case down from their case page, giving their reason. We consider every request, and{" "}
            <strong>the final decision on whether a case is published or removed is ours</strong>.
          </li>
          <li>Visitors may vote and share opinions on cases. These are opinions only and never change a decision. We may remove any opinion.</li>
        </ul>
      </Section>

      <Section id="conduct" n={next()} title="Rules of conduct, suspension and closure">
        <p>You must not:</p>
        <ul>
          <li>post fake jobs, fake quotes, fake reviews or misleading information;</li>
          <li>harass, threaten or discriminate against anyone, or use contact details for anything other than the job;</li>
          <li>take payment for work you do not intend to do, or refuse to pay for work properly done;</li>
          <li>copy, scrape or resell data from the site, or try to get into parts of it you are not allowed to;</li>
          <li>break the law, including aviation, privacy and consumer law.</li>
        </ul>
        <p>
          We may remove content, hide a profile, give a strike, suspend or close an account if we reasonably believe these terms have been
          broken, and we will usually tell you why. You can close your account at any time by contacting us.
        </p>
      </Section>

      <Section id="content" n={next()} title="Your content">
        <p>
          You keep ownership of what you upload (such as profile details, portfolio links, statements and evidence). You give us permission
          to store, show and use it to run the site, for example to show your profile, send your quote, or review a dispute. You must have
          the right to share anything you upload. The site&apos;s design, text and software belong to us.
        </p>
        <p>
          Pilots can add photos and short videos of past jobs to their profile. Before upload, each one is resized and marked with the
          pilot&apos;s business name and hireadrone.co, and sound and hidden location details are removed; only that marked copy is stored
          and shown. By adding work you confirm it is yours, that the client agreed to it being shown, and that it does not show anyone&apos;s
          face, number plate or private property without their consent. We may hide or delete any item. Deleting an item from your pilot
          desk removes it from the site.
        </p>
      </Section>

      <Section id="liability" n={next()} title="Our liability">
        <ul>
          <li>
            <strong>Nothing in these terms limits our liability for death or personal injury caused by our negligence, for fraud, or for
            anything else the law does not allow us to limit.</strong>
          </li>
          <li>
            Because we are not a party to jobs, we are not responsible for a pilot&apos;s or client&apos;s acts or omissions, the work, payment
            between them, or damage caused during a job. Claims about a job should be made against the other side, and the pilot&apos;s insurance.
          </li>
          <li>
            If you use the site as a consumer, we are responsible for loss you suffer that is a foreseeable result of us breaking these terms
            or failing to use reasonable care and skill. We are not responsible for business losses.
          </li>
          <li>
            If you use the site for business, we are not liable for loss of profit, revenue, business or data, or for indirect loss, and our
            total liability to you in any 12 months is limited to the greater of £100 or the amount you paid us in those 12 months.
          </li>
        </ul>
      </Section>

      <Section id="law" n={next()} title="Changes, complaints and the law">
        <ul>
          <li>
            We may update these terms. We will show the new date at the top and, for important changes affecting paid features, tell you by
            email at least 30 days before they apply.
          </li>
          <li>If you have a complaint about us, contact us using the details in section 1. We aim to reply within 14 days.</li>
          <li>
            These terms are governed by the law of England and Wales, and the courts of England and Wales can hear any dispute. If you are a
            consumer living in Scotland or Northern Ireland, you can also bring proceedings in your local courts.
          </li>
          <li>If any part of these terms cannot be enforced, the rest still applies.</li>
        </ul>
        <p className="readout text-xs text-slate-500">Version: {LEGAL.updated}</p>
      </Section>
    </LegalShell>
  );
}
