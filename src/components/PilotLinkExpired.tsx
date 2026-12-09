import Link from "next/link";

/** Shown when a pilot's private link is unknown or replaced. */
export default function PilotLinkExpired() {
  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center py-16">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <p className="readout-label">Link not recognised</p>
        <h1 className="mt-2 text-2xl font-bold text-white">This link has expired</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Private links stop working when a newer one is sent. Ask for a fresh link and we will email it to the
          address you signed up with.
        </p>
        <Link href="/pilot/bids" className="btn-primary mt-6">
          Email me a new link
        </Link>
      </div>
    </div>
  );
}
