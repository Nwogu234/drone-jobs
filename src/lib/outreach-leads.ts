import { getMarket } from "@/config/markets";
import { getService } from "@/config/services";
import { FOUNDER_OFFER, claimUrl, commissionFreeUntil, unsubscribeUrl, type Prospect } from "@/lib/outreach";

/** The merge fields each claim email uses, for Instantly or a CSV. */
export const LEAD_COLUMNS = [
  "email",
  "company_name",
  "website",
  "country",
  "city",
  "services",
  "regulator",
  "claim_url",
  "unsubscribe_url",
  "founder_credits",
  "commission_free_until",
] as const;

export function leadVariables(p: Prospect): Record<(typeof LEAD_COLUMNS)[number], string> {
  const market = getMarket(p.country_code);
  const services = p.specialties.map((s) => getService(s)?.shortName.toLowerCase() ?? s);
  return {
    email: p.business_email ?? "",
    company_name: p.business_name,
    website: p.website ?? "",
    country: market?.name ?? p.country_code ?? "",
    city: p.city ?? "",
    services: services.length ? services.slice(0, 3).join(", ") : "drone work",
    regulator: market?.regulatorShort ?? "",
    claim_url: claimUrl(p.id),
    unsubscribe_url: unsubscribeUrl(p.id),
    founder_credits: String(FOUNDER_OFFER.founderCredits),
    commission_free_until: commissionFreeUntil(),
  };
}

