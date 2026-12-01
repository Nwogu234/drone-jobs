import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Job alert emails", robots: { index: false, follow: false } };

export default function AlertsPage({ searchParams }: { searchParams: { state?: string } }) {
  const off = searchParams.state === "off";
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-2xl font-bold text-white">{off ? "Job alert emails are off" : "This link did not work"}</h1>
      <p className="mt-4 text-slate-300">
        {off
          ? "We will not email you about new jobs any more. Your listing, credits and any WhatsApp or browser alerts you turned on stay as they are. You can switch emails back on from your pilot desk."
          : "The link may be incomplete. Open the newest job alert email and try again, or reply to it and we will switch alerts off for you."}
      </p>
      <p className="mt-6">
        <Link href="/pilot/bids" className="text-brand-300 underline">
          Open my pilot desk
        </Link>
      </p>
    </main>
  );
}
