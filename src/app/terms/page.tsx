import type { Metadata } from "next";
import Link from "next/link";
import { DISPUTE_RULES } from "@/config/disputes";
import { SITE } from "@/config/site";

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description: `The terms for using ${SITE.name}, including the Dispute Lab and the public case gallery.`,
  alternates: { canonical: "/terms" },
};

const UPDATED = "28 November 2026";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mt-10 text-xl font-bold text-white">{title}</h2>
      <div className="mt-3 space-y-3 text-slate-300">{children}</div>
    </section>
  );
}

export default function TermsPage() {
  return (
    <div className="container-page max-w-3xl pb-14 pt-6 lg:pt-10">
      <p className="eyebrow">Terms</p>
      <h1 className="mt-3 text-3xl font-bold text-white">Terms and Conditions</h1>
      <p className="readout mt-2 text-xs text-slate-500">Last updated {UPDATED}</p>

      <p className="mt-6 text-slate-300">
        These terms apply to everyone who uses {SITE.name} ({SITE.url.replace(/^https?:\/\//, "")}): clients who post jobs and
        pilots who list their services. By posting a job, listing as a pilot, or raising or answering a dispute, you agree to them.
      </p>

      <Section id="marketplace" title="1. What we do">
        <p>
          {SITE.name} introduces clients to drone pilots. The agreement for any job is between the client and the pilot. We are
          not a party to it, we do not hold or handle payments for jobs, and we cannot force anyone to pay or refund.
        </p>
        <p>
          Pilots are responsible for holding the licences, permissions and insurance the law requires where they fly, and for
          flying safely. Clients should check a pilot&apos;s credentials before booking.
        </p>
      </Section>

      <Section id="dispute-lab" title="2. The Dispute Lab">
        <p>
          If a job goes wrong, either the client or the pilot can raise a case in the <Link href="/dispute-lab" className="text-brand-300 underline">Dispute Lab</Link>.
          Both sides may submit statements and evidence. An AI system reviews the evidence and recommends a decision, and a member
          of our team checks and approves every decision before it is final.
        </p>
        <p>
          A Dispute Lab decision is a platform decision about whether our standards were broken. It is not a legal ruling and does
          not stop either side from going to court. Where a decision says money should be paid or refunded, we cannot enforce it,
          but the winning side may use our case report as evidence.
        </p>
        <p>
          The other side has {DISPUTE_RULES.responseDays} days to respond. If they do not, we may decide on the evidence we have.
          Either side may appeal a decision once, within {DISPUTE_RULES.appealDays} days. The appeal decision is final on the platform.
        </p>
        <p>
          We may give a strike to a pilot or a client who breaks our standards. {DISPUTE_RULES.strikesToSuspend} strikes within{" "}
          {DISPUTE_RULES.strikeMonths} months suspends the account: a pilot is hidden and receives no new jobs, and a client can no
          longer post jobs. A strike removed on appeal does not count.
        </p>
        <p>
          Evidence you upload is stored privately. Only the two sides of the case and our team can open it. Do not upload
          anything you do not have the right to share.
        </p>
      </Section>

      <Section id="case-gallery" title="3. The public case gallery">
        <p>
          To show how disputes are handled, {SITE.name} has the exclusive right to choose any decided case and publish an
          anonymous summary of it in the <Link href="/dispute-lab/cases" className="text-brand-300 underline">public case gallery</Link>.
          By taking part in a dispute you agree to this.
        </p>
        <p>
          A published summary never includes names, business names, contact details, addresses, photos, videos or the original
          evidence. Our team reviews every summary before it is published.
        </p>
        <p>
          Either side may ask us to take a case down from the gallery from their case page, giving their reason. We will consider
          every request, and the final decision on whether a case is published or removed is ours alone.
        </p>
        <p>
          Visitors may vote on whether a decision was fair and share opinions. Votes and opinions are opinions only and never
          change a decision. We check opinions before they appear and may remove any of them.
        </p>
      </Section>

      <Section id="changes" title="4. Changes to these terms">
        <p>We may update these terms. The date at the top shows when they last changed.</p>
      </Section>
    </div>
  );
}
