"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container-page py-20 text-center">
      <p className="readout text-sm font-semibold text-amber-300">Signal lost</p>
      <h1 className="mt-3 text-3xl font-extrabold text-white sm:text-4xl">This page did not load.</h1>
      <p className="mx-auto mt-3 max-w-lg text-slate-400">
        Nothing you entered was sent. Try again, or head back to the desk.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className="btn-primary">
          Try again
        </button>
        <Link href="/" className="btn-secondary">
          Back to the desk
        </Link>
      </div>
    </div>
  );
}
