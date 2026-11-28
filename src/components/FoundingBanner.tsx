import Link from "next/link";
import { SITE } from "@/config/site";

export default function FoundingBanner({ countryName }: { countryName?: string }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-500/15 via-amber-400/10 to-slate-900 p-6 sm:p-8">
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">
            For commercial drone pilots
          </p>
          <p className="mt-2 text-2xl font-extrabold leading-tight text-white sm:text-3xl">
            Claim 1 of {SITE.foundingSpotsPerCountry} Founding Pilot Spots{" "}
            {countryName ? `in ${countryName}` : "per Country"} (0% Commission)
          </p>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">
            Free listing for life as a Founding Pilot. Job briefs inside your travel radius land in
            your inbox, you quote the client directly and keep 100% of the fee.
          </p>
        </div>
        <Link href="/join" className="btn-amber shrink-0 !px-6 !py-3.5 !text-base">
          Claim my free spot →
        </Link>
      </div>
    </div>
  );
}
