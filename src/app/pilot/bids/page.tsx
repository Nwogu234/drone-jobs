import type { Metadata } from "next";
import Link from "next/link";
import PilotLinkRequest from "@/components/PilotLinkRequest";

export const metadata: Metadata = {
  title: "Automatic bids for pilots",
  description:
    "Listed drone pilots can set a standing quote per service. Clients see it the moment they send a matching brief.",
  alternates: { canonical: "/pilot/bids" },
};

export default function PilotBidsLanding() {
  return (
    <div className="container-page py-10 lg:py-16">
      <div className="mx-auto max-w-xl">
        <p className="eyebrow">For listed pilots</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          Quote first, automatically
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-300">
          Set your usual price for each service once. When a client sends a brief inside your
          range, they see your quote on the dispatch screen straight away. Enter the email you
          signed up with and we will send your private settings link.
        </p>
        <PilotLinkRequest />
        <p className="mt-6 text-sm text-slate-400">
          Not listed yet?{" "}
          <Link href="/join" className="prose-link">
            Join as a Founding Pilot
          </Link>
          . It takes two minutes.
        </p>
      </div>
    </div>
  );
}
