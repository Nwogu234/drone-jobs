import { Resolver } from "dns/promises";

/**
 * Health checks for cold-email sending domains: is the domain on a public
 * domain blacklist, and are its email records (MX, SPF, DMARC) in place?
 *
 * The automatic check is a first look. A worker confirms with the public test
 * sites (links below) before a domain is marked as listed.
 */

export interface DomainCheck {
  checkedAt: string;
  /** Lists that say the domain is listed. */
  listedOn: string[];
  /** Lists that refused or did not answer the lookup. */
  couldNotCheck: string[];
  mx: boolean;
  spf: boolean;
  dmarc: boolean;
}

export type DomainStatus = "active" | "watch" | "listed" | "retired";

export interface SendingDomain {
  id: string;
  created_at: string;
  domain: string;
  provider: string;
  mailboxes: string;
  status: DomainStatus;
  last_checked_at: string | null;
  last_check: DomainCheck | null;
  listed_evidence: string | null;
  paused_in_instantly: boolean;
  cancelled_at_provider: boolean;
  retire_reason: string | null;
  retired_at: string | null;
  handled_by: string | null;
  notes: string | null;
}

/** Domain blacklists that can be asked by DNS. Answers in these ranges mean "we refused the question". */
const LISTS: { name: string; zone: string; refused: (ip: string) => boolean }[] = [
  { name: "Spamhaus DBL", zone: "dbl.spamhaus.org", refused: (ip) => ip.startsWith("127.255.255.") },
  { name: "SURBL", zone: "multi.surbl.org", refused: (ip) => ip === "127.0.0.1" },
  { name: "URIBL", zone: "multi.uribl.com", refused: (ip) => ip === "127.0.0.1" },
];

/** Public test pages a worker uses to confirm. */
export function testLinks(domain: string): { label: string; href: string }[] {
  const d = encodeURIComponent(domain);
  return [
    { label: "MXToolbox blacklist check", href: `https://mxtoolbox.com/SuperTool.aspx?action=blacklist%3a${d}&run=toolpage` },
    { label: "Spamhaus lookup", href: `https://check.spamhaus.org/results/?query=${d}` },
    { label: "MXToolbox email records", href: `https://mxtoolbox.com/SuperTool.aspx?action=mx%3a${d}&run=toolpage` },
  ];
}

export function normaliseDomain(value: string): string | null {
  const domain = value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
  return /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain) ? domain : null;
}

function withTimeout<T>(promise: Promise<T>, ms = 4000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ]);
}

async function txt(resolver: Resolver, name: string): Promise<string[]> {
  try {
    return (await withTimeout(resolver.resolveTxt(name))).map((parts) => parts.join(""));
  } catch {
    return [];
  }
}

export async function checkDomain(domain: string): Promise<DomainCheck> {
  const resolver = new Resolver({ timeout: 3000, tries: 1 });
  const listedOn: string[] = [];
  const couldNotCheck: string[] = [];

  await Promise.all(
    LISTS.map(async (list) => {
      try {
        const answers = await withTimeout(resolver.resolve4(`${domain}.${list.zone}`));
        if (answers.length === 0) return;
        if (answers.every(list.refused)) couldNotCheck.push(list.name);
        else listedOn.push(list.name);
      } catch (error) {
        const code = (error as { code?: string }).code;
        // NXDOMAIN / no data = not listed. Anything else = could not ask.
        if (code !== "ENOTFOUND" && code !== "ENODATA") couldNotCheck.push(list.name);
      }
    }),
  );

  const [mx, rootTxt, dmarcTxt] = await Promise.all([
    withTimeout(resolver.resolveMx(domain)).catch(() => []),
    txt(resolver, domain),
    txt(resolver, `_dmarc.${domain}`),
  ]);

  return {
    checkedAt: new Date().toISOString(),
    listedOn,
    couldNotCheck,
    mx: mx.length > 0,
    spf: rootTxt.some((t) => t.toLowerCase().startsWith("v=spf1")),
    dmarc: dmarcTxt.some((t) => t.toLowerCase().startsWith("v=dmarc1")),
  };
}

/** What a check suggests. A worker still confirms before marking a domain as listed. */
export function suggestedStatus(check: DomainCheck): "active" | "watch" {
  return check.listedOn.length > 0 || !check.mx || !check.spf || !check.dmarc ? "watch" : "active";
}

/** Check again when the last check is older than this. */
export const DOMAIN_CHECK_HOURS = 12;
