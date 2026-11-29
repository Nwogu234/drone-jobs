import type { Metadata } from "next";
import Link from "next/link";
import HeroBackdrop from "@/components/HeroBackdrop";
import RaiseDisputeForm from "@/components/dispute/RaiseDisputeForm";
import { DISPUTE_RULES, STRIKE_POLICY } from "@/config/disputes";
import { SITE } from "@/config/site";

export const metadata: Metadata = {
  title: "Dispute Lab: Fair Decisions When a Drone Job Goes Wrong",
  description: `Raise a dispute about a drone job booked through ${SITE.name}. Both sides give evidence, our AI weighs it, and our team checks every decision.`,
  alternates: { canonical: "/dispute-lab" },
};

const STEPS = [
  { title: "File", body: "Tell us what happened and upload your proof: messages, invoices, payment receipts, photos and videos." },
  { title: "Rundown", body: "Our AI separates what your evidence shows from what is only said, and writes a neutral rundown." },
  { title: "Defence", body: `The other side is asked to defend themselves, with ${DISPUTE_RULES.responseDays} days to reply with their side and evidence.` },
  { title: "Decision", body: `The AI weighs both sides. If anything is unclear, it asks either side follow-up questions or for more proof (${DISPUTE_RULES.infoDays} days to answer each round), then recommends a decision. A senior member of our team checks it before it is final.` },
];

export default function DisputeLabPage() {
  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[28rem]" aria-hidden="true">
        <HeroBackdrop />
      </div>
      <div className="container-page relative pb-12 pt-6 lg:py-14">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
          <div>
            <p className="eyebrow">Dispute Lab</p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              When a job goes wrong, the evidence decides.
            </h1>
            <p className="mt-4 text-slate-300">
              Not paid? Work not done, or not what you agreed? Raise a case. Both sides are heard, every
              decision is checked by a person, and pilots or clients who break our standards get strikes.
            </p>

            <ol className="mt-8 space-y-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-4">
                  <span className="readout flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-400/50 text-xs text-brand-300">
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-semibold text-white">{step.title}</p>
                    <p className="text-sm text-slate-400">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="card mt-8 p-5">
              <p className="readout-label !text-slate-300">The rules</p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-300">
                <li>
                  {SITE.name} does not hold your money and cannot force a refund or payment. A decision is a
                  platform decision, not a legal ruling.
                </li>
                <li>
                  Both sides get a case report with the decision and our findings. The winning side can use it as
                  evidence, for example in the small claims court.
                </li>
                {STRIKE_POLICY.map((line) => (
                  <li key={line}>{line}</li>
                ))}
                <li>
                  If the other side does not reply within {DISPUTE_RULES.responseDays} days, the case is decided on the
                  evidence we have. Each case can be appealed once, by either side, within {DISPUTE_RULES.appealDays} days, and the appeal looks at the whole case again.
                </li>
                <li>
                  Evidence is stored privately. Only the two sides and our team can open it.
                </li>
                <li>
                  We may publish an anonymous summary of any decided case in the case gallery. Either side can ask us to keep it
                  out, and the final decision is ours. See our <Link href="/terms#dispute-lab" className="text-brand-300 underline">terms</Link>.
                </li>
              </ul>
            </div>
          </div>

          <div className="lg:pt-10">
            <RaiseDisputeForm />
            <Link href="/dispute-lab/cases" className="card mt-4 block p-5 hover:border-brand-400/50">
              <p className="font-semibold text-white">See how we decide</p>
              <p className="mt-1 text-sm text-slate-400">
                How we decide, and anonymous summaries of decided cases as we publish them, where you can vote on whether each decision was fair.
              </p>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
