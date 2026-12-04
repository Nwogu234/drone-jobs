import Link from "next/link";
import type { Metadata } from "next";
import WorldwideRegisterForm from "@/components/WorldwideRegisterForm";
import { OTHER_COUNTRIES, getOtherCountry } from "@/config/countries";
import { MARKET_LIST } from "@/config/markets";
import { SITE } from "@/config/site";

export const metadata: Metadata = {
  title: "Register as a Drone Pilot in Your Country",
  description: `Drone pilots anywhere in the world can register free with ${SITE.name}. We open jobs in a country once enough pilots are there.`,
  alternates: { canonical: "/join/worldwide" },
};

export default function WorldwideJoinPage({
  searchParams,
}: {
  searchParams: { country?: string; src?: string };
}) {
  const preset = getOtherCountry(searchParams.country)?.code ?? "";
  const source = typeof searchParams.src === "string" ? searchParams.src.slice(0, 60) : undefined;
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:py-16">
      <p className="eyebrow">Drone pilots worldwide</p>
      <h1 className="mt-2 text-3xl font-bold text-white sm:text-4xl">Register for your country</h1>
      <p className="mt-4 text-slate-300">
        Jobs are open in {MARKET_LIST.map((m) => m.name).join(", ")}. Flying somewhere else? Register free now. We open
        a country once enough pilots and clients are there, and registered pilots are first in.
      </p>
      <ul className="mt-4 space-y-1 text-sm text-slate-400">
        <li>✓ Free, and nothing is shown publicly until your country opens</li>
        <li>✓ One confirmation email, then launch news only if you ask for it</li>
        <li>
          ✓ In one of the open countries?{" "}
          <Link href="/join" className="prose-link">
            Use the main sign-up instead
          </Link>
        </li>
      </ul>
      <div className="mt-8">
        <WorldwideRegisterForm countries={OTHER_COUNTRIES} initialCountry={preset} source={source} />
      </div>
    </main>
  );
}
