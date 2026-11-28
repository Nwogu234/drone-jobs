import { MARKET_LIST, getMarket } from "@/config/markets";

/**
 * Countries outside the launch markets. Visitors there can still post a brief,
 * which is saved for hand-matching instead of automatic pilot alerts.
 * Codes are lowercase ISO 3166-1 alpha-2.
 */
const ISO_CODES =
  "af al dz ad ao ag ar am at az bs bh bd bb by be bz bj bt bo ba bw br bn bg bf bi cv kh cm cf td cl cn co km cg cd cr ci hr cu cy cz dk dj dm do ec eg sv gq er ee sz et fj fi fr ga gm ge gh gr gd gt gn gw gy ht hn hk hu is in id ir iq il it jm jp jo kz ke ki kw kg la lv lb ls lr ly li lt lu mg mw my mv ml mt mh mr mu mx fm md mc mn me ma mz mm na nr np nl nz ni ne mk no om pk pw ps pa pg py pe ph pl pt qa ro rw kn lc vc ws sm st sa sn rs sc sl sg sk si sb so kr ss es lk sd sr se ch sy tw tj tz th tl tg to tt tn tr tm tv ug ua us uy uz vu ve vn ye zm zw";

const MARKET_ISO = new Set(MARKET_LIST.map((m) => m.isoCode.toLowerCase()));

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

export interface OtherCountry {
  code: string;
  name: string;
}

export const OTHER_COUNTRIES: OtherCountry[] = ISO_CODES.split(" ")
  .filter((code) => !MARKET_ISO.has(code))
  .map((code) => ({ code, name: regionNames.of(code.toUpperCase()) ?? code.toUpperCase() }))
  .sort((a, b) => a.name.localeCompare(b.name));

const BY_CODE = new Map(OTHER_COUNTRIES.map((c) => [c.code, c]));

export function getOtherCountry(code: string | undefined | null): OtherCountry | undefined {
  return code ? BY_CODE.get(code.toLowerCase()) : undefined;
}

/** Display name for a launch market or any other supported country code. */
export function anyCountryName(code: string): string {
  return getMarket(code)?.name ?? getOtherCountry(code)?.name ?? code.toUpperCase();
}
