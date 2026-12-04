import type { Metadata } from "next";
import Link from "next/link";
import { ContactBlock, LegalShell, Section } from "@/components/LegalPage";
import { DISPUTE_RULES } from "@/config/disputes";
import { LEGAL, operatorLine } from "@/config/legal";
import { SITE } from "@/config/site";
import { ADS_ENABLED } from "@/lib/ad-tracking";

export const metadata: Metadata = {
  title: "Privacy Policy and Cookies",
  description: `How ${SITE.name} collects, uses and protects personal data, your rights under UK GDPR, and the cookies we use.`,
  alternates: { canonical: "/privacy" },
};

const SECTIONS = [
  { id: "who", title: "Who is responsible for your data" },
  { id: "what", title: "What we collect" },
  { id: "why", title: "Why we use it and our lawful bases" },
  { id: "ai", title: "AI and automated decisions" },
  { id: "sharing", title: "Who we share it with" },
  { id: "transfers", title: "Data sent outside the UK" },
  { id: "retention", title: "How long we keep it" },
  { id: "rights", title: "Your rights" },
  { id: "cookies", title: "Cookies and similar technology" },
  { id: "security", title: "Security and changes" },
];

const PROVIDERS = [
  ["Supabase", "Database and private file storage"],
  ["Vercel", "Hosting the website and counting visits (Web Analytics, no cookies)"],
  ["Resend", "Sending emails"],
  ["Anthropic", "AI that reviews dispute evidence and drafts messages for our team"],
  ["Stripe", "Taking payments for credits and Pro"],
  ["Meta (WhatsApp)", "WhatsApp job alerts, if you turn them on"],
  ["Your browser's push service (for example Google or Apple)", "Browser job alerts, if you turn them on"],
  ["Komoot (Photon) and postcodes.io", "Suggesting and checking addresses as you type"],
  ...(ADS_ENABLED
    ? [["Google (Google Ads)", "Showing our search ads and, only if you accept the cookie, measuring which ads lead to a quote request or sign-up"]]
    : []),
];

export default function PrivacyPage() {
  let n = 0;
  const next = () => (n += 1);
  return (
    <LegalShell
      eyebrow="Privacy"
      title="Privacy Policy and Cookies"
      toc={SECTIONS}
      intro={
        <p>
          This policy explains what personal data {SITE.name} collects, why, and the rights you have under UK data protection law (the UK
          GDPR and the Data Protection Act 2018). It applies to clients, pilots, people named in pre-built profiles, people involved in
          disputes, and visitors.
        </p>
      }
    >
      <Section id="who" n={next()} title="Who is responsible for your data">
        <p>
          {operatorLine(SITE.name)}, and is the &quot;controller&quot; of your personal data.
          {LEGAL.icoNumber ? ` We are registered with the Information Commissioner's Office (ICO), number ${LEGAL.icoNumber}.` : ""} Contact us about
          anything in this policy:
        </p>
        <ContactBlock />
      </Section>

      <Section id="what" n={next()} title="What we collect">
        <ul>
          <li><strong>Clients:</strong> name, email, phone number (optional), the job&apos;s location, service, timing and details.</li>
          <li>
            <strong>Pilots:</strong> business and contact name, email, WhatsApp number (optional), base location and travel radius, licence
            and certification details, insurance status, services, equipment, portfolio link, credits and payment history, bid settings.
          </li>
          <li>
            <strong>Pre-built profiles:</strong> business information that is already public, such as a drone business&apos;s name, website,
            area and services. We do not collect private contact details for these.
          </li>
          <li>
            <strong>Disputes:</strong> statements, photos, videos, documents and messages the two sides upload, our AI&apos;s summaries,
            decisions, strikes and appeals.
          </li>
          <li><strong>Payments:</strong> Stripe handles card details. We receive confirmation of the payment, the amount and the last digits of the card.</li>
          <li><strong>Alerts:</strong> your WhatsApp number or browser push address if you turn alerts on.</li>
          <li><strong>Our team:</strong> name, email and role of each admin account.</li>
          <li>
            <strong>Technical data:</strong> IP address and basic request logs, kept briefly for security and to stop abuse.
          </li>
          <li>
            <strong>Public posts:</strong> to find people asking for drone work, our team may look at public social media posts. We only use
            the text of the public post and reply in public.
          </li>
        </ul>
      </Section>

      <Section id="why" n={next()} title="Why we use it and our lawful bases">
        <ul>
          <li>
            <strong>To run the marketplace</strong> (send your brief to pilots, show profiles, send quotes, sell credits and Pro): this is
            needed to provide the service you asked for (<em>contract</em>).
          </li>
          <li>
            <strong>To handle disputes, strikes and fraud</strong>, and to keep the marketplace safe: our <em>legitimate interests</em> in a
            trustworthy marketplace, and yours in having problems resolved fairly.
          </li>
          <li>
            <strong>Pre-built profiles</strong> from public business information: our <em>legitimate interest</em> in helping clients find pilots.
            The business can claim or remove the profile at any time.
          </li>
          <li><strong>WhatsApp and browser alerts:</strong> your <em>consent</em>, which you can withdraw at any time.</li>
          <li><strong>Accounting, tax and legal claims:</strong> our <em>legal obligations</em> and <em>legitimate interests</em>.</li>
          <li>
            <strong>The public case gallery:</strong> we only publish anonymous summaries with no names, contact details, photos or videos,
            so they are not personal data. See our <Link href="/terms#case-gallery">Terms</Link>.
          </li>
        </ul>
        <p>We do not sell your personal data, and we do not use it for third-party advertising.</p>
      </Section>

      <Section id="ai" n={next()} title="AI and automated decisions">
        <p>
          In the Dispute Lab, an AI system (provided by Anthropic) reads the statements and evidence and recommends a decision. A member of
          our team reviews every recommendation and makes the final decision, so no decision with legal or similarly significant effects is
          made by automated means alone. Anthropic processes this data on our behalf and does not use it to train its models.
        </p>
      </Section>

      <Section id="sharing" n={next()} title="Who we share it with">
        <ul>
          <li>
            <strong>The other side of a job:</strong> clients&apos; contact details go to the pilots who quote on their job, and pilots&apos;
            details go to the clients they quote.
          </li>
          <li><strong>The other side of a dispute:</strong> they see the statements and evidence as explained on the case page.</li>
          <li>
            <strong>Service providers</strong> who process data for us under contract:
            <ul className="mt-2">
              {PROVIDERS.map(([who, what]) => (
                <li key={who}>{who}: {what}</li>
              ))}
            </ul>
          </li>
          <li><strong>Authorities or courts</strong> where the law requires it, or to protect people from harm or fraud.</li>
        </ul>
      </Section>

      <Section id="transfers" n={next()} title="Data sent outside the UK">
        <p>
          Some of our providers store or process data outside the UK, for example in the European Union or the United States. When they do,
          the transfer is protected by UK adequacy regulations (including the UK-US data bridge) or by the UK&apos;s approved contract terms.
        </p>
      </Section>

      <Section id="retention" n={next()} title="How long we keep it">
        <ul>
          <li>Job briefs and quotes: up to 2 years after the job was posted.</li>
          <li>Pilot profiles: while the profile is active, then up to 1 year after it is closed.</li>
          <li>Payment and credit records: 6 years, as tax law requires.</li>
          <li>Dispute records and evidence: up to 6 years after the case closes, because that is how long a court claim can be brought.</li>
          <li>Strikes count for {DISPUTE_RULES.strikeMonths} months, and the record is kept with the dispute.</li>
          <li>Security logs: up to 30 days.</li>
        </ul>
      </Section>

      <Section id="rights" n={next()} title="Your rights">
        <p>You have the right to:</p>
        <ul>
          <li>get a copy of your personal data;</li>
          <li>have it corrected or deleted;</li>
          <li>object to, or ask us to restrict, how we use it;</li>
          <li>take it to another service (data portability);</li>
          <li>withdraw consent where we rely on it, such as alerts.</li>
        </ul>
        <p>
          Contact us to use these rights. We reply within one month. Some data we must keep, for example payment records or the record of a
          decided dispute, and we will tell you if that applies. If you are unhappy with how we handle your data, you can complain to the
          Information Commissioner&apos;s Office at <a href="https://ico.org.uk/make-a-complaint/">ico.org.uk</a>.
        </p>
      </Section>

      <Section id="cookies" n={next()} title="Cookies and similar technology">
        {ADS_ENABLED ? (
          <p>We use cookies and browser storage that the site needs to work or that remember a choice you made. We also use one kind of advertising cookie, from Google Ads, but only if you press Accept on our cookie banner.</p>
        ) : (
          <p>We only use cookies and browser storage that the site needs to work or that remember a choice you made. We do not use advertising or tracking cookies, so we do not show a cookie banner.</p>
        )}
        <ul>
          <li><strong>Admin sign-in cookie</strong>: keeps our team signed in to the admin pages (12 hours).</li>
          <li><strong>Case gallery cookie</strong> (dl_voter): a random code so each visitor votes once on a case (1 year).</li>
          <li><strong>Country choice</strong>: your chosen country is remembered in your browser&apos;s local storage.</li>
          <li><strong>Payments</strong>: Stripe sets its own cookies on its checkout page to prevent fraud.</li>
          {ADS_ENABLED && (
            <>
              <li><strong>Cookie choice</strong>: whether you accepted or rejected the Google Ads cookie, in your browser&apos;s local storage.</li>
              <li>
                <strong>Google Ads conversion cookies</strong> (_gcl_au, _gcl_aw), only if you accept: tell Google that a visit that started from one
                of our ads went on to send a quote request or sign up, so we know which ads are worth paying for (up to 90 days). We switch off
                ad personalisation, so they are not used to show you ads elsewhere. You can change your mind with &quot;Cookie settings&quot; at the
                bottom of every page.
              </li>
            </>
          )}
        </ul>
        {ADS_ENABLED && (
          <p>
            When you arrive from one of our Google ads, the link carries the ad&apos;s campaign, keyword and a click code. If you then send a quote
            request, we save those details with it, whatever your cookie choice, so we can see which searches bring real jobs. This uses our
            legitimate interest in spending our advertising budget sensibly, and nothing is stored on your device for it.
          </p>
        )}
        <p>We count visits with Vercel Web Analytics, which sets no cookies and stores nothing on your device. It records the page you viewed, the site that referred you, and your rough country, browser and device type, and it does not identify you or follow you across other sites.</p>
        {!ADS_ENABLED && <p>If we ever add analytics or advertising cookies, we will ask for your consent first.</p>}
      </Section>

      <Section id="security" n={next()} title="Security and changes">
        <p>
          Data is sent over encrypted connections. Private data is locked down so that only our server can read it, dispute evidence is kept
          in private storage, and private links are stored only in scrambled (hashed) form. No system is perfectly secure; if a breach puts
          you at risk, we will tell you and the ICO as the law requires.
        </p>
        <p>We may update this policy. The date at the top shows when it last changed.</p>
      </Section>
    </LegalShell>
  );
}
