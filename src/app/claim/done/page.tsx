import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Done",
  robots: { index: false, follow: false },
};

const STATES: Record<string, { title: string; body: string }> = {
  removed: {
    title: "Draft deleted.",
    body: "We have deleted the draft profile and everything in it. Your address is on our do-not-contact list, so you will not hear from us again.",
  },
  unsubscribed: {
    title: "Unsubscribed.",
    body: "You will not get any more emails from us. Your draft profile stays private and unpublished. You can still claim it from the link in our email, or delete it below.",
  },
  invalid: {
    title: "Link not recognised.",
    body: "This link is not valid or the draft was already deleted. Reply to our email and we will sort it out by hand.",
  },
};

export default function ClaimDonePage({ searchParams }: { searchParams?: { state?: string; t?: string } }) {
  const state = STATES[searchParams?.state ?? ""] ?? STATES.invalid;
  const token = searchParams?.state === "unsubscribed" ? searchParams?.t : undefined;
  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center py-16">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <p className="eyebrow eyebrow-amber">Dispatch desk</p>
        <h1 className="mt-2 text-2xl font-bold text-white">{state.title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">{state.body}</p>
        {token && (
          <form method="post" action="/api/claim/remove" className="mt-5">
            <input type="hidden" name="t" value={token} />
            <button type="submit" className="btn-secondary w-full">
              Also delete my draft profile
            </button>
          </form>
        )}
        <Link href="/" className="prose-link mt-5 inline-block text-sm">
          Go to the homepage
        </Link>
      </div>
    </div>
  );
}
