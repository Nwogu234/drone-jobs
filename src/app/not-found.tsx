import Link from "next/link";
import { MARKET_LIST } from "@/config/markets";

export default function NotFound() {
  return (
    <div className="container-page py-20 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 text-3xl font-extrabold text-white sm:text-4xl">
        This page has flown out of range
      </h1>
      <p className="mx-auto mt-3 max-w-lg text-slate-400">
        The page you are looking for does not exist. Pick a country below or head home to request
        quotes.
      </p>
      <ul className="mx-auto mt-8 flex max-w-2xl flex-wrap justify-center gap-2">
        {MARKET_LIST.map((market) => (
          <li key={market.code}>
            <Link
              href={`/${market.code}`}
              className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-sm text-slate-300 hover:border-brand-500/60 hover:text-white"
            >
              {market.flag} {market.name}
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/" className="btn-primary mt-8">
        Back to home
      </Link>
    </div>
  );
}
