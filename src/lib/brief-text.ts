import { anyCountryName } from "@/config/countries";
import { getService, urgencyLabel } from "@/config/services";
import type { JobBrief } from "@/lib/types";
import { whatsappDigits } from "@/lib/validation";

type BriefSummary = Pick<
  JobBrief,
  | "country_code"
  | "client_name"
  | "client_email"
  | "client_phone"
  | "job_location_query"
  | "service_slug"
  | "urgency"
  | "project_details"
> &
  Partial<Pick<JobBrief, "custom_title">>;

export function serviceName(slug: string): string {
  if (slug === "custom") return "Custom drone job";
  return getService(slug)?.name ?? slug;
}

/** What the job is called: the client's own title for a custom job, else the service. */
export function briefServiceLabel(brief: Pick<JobBrief, "service_slug"> & Partial<Pick<JobBrief, "custom_title">>): string {
  return brief.custom_title || serviceName(brief.service_slug);
}

/** Short job reference shown to the client and in /admin, e.g. DJ-1A2B3C4D. */
export function briefReference(id: string): string {
  return `DJ-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export function countryName(code: string): string {
  return anyCountryName(code);
}

/** WhatsApp message a dispatcher sends to a matched pilot. */
export function buildPilotWhatsAppMessage(
  brief: BriefSummary,
  pilotContactName: string,
  distanceKm?: number,
): string {
  const firstName = pilotContactName.trim().split(/\s+/)[0] || "there";
  const lines = [
    `Hi ${firstName}, new drone job lead from Hire a Drone:`,
    "",
    `Service: ${briefServiceLabel(brief)}`,
    `Location: ${brief.job_location_query}, ${countryName(brief.country_code)}` +
      (typeof distanceKm === "number" ? ` (about ${Math.round(distanceKm)} km from you)` : ""),
    `Timing: ${urgencyLabel(brief.urgency)}`,
  ];
  if (brief.project_details) lines.push(`Details: ${brief.project_details}`);
  lines.push(
    "",
    `Client: ${brief.client_name}`,
    `Email: ${brief.client_email}`,
  );
  if (brief.client_phone) lines.push(`Phone: ${brief.client_phone}`);
  lines.push(
    "",
    "Quote the client directly. 0% commission, they pay you. Can you take this one?",
  );
  return lines.join("\n");
}

export function buildWhatsAppLink(phone: string | null | undefined, message: string): string | null {
  const digits = whatsappDigits(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** "a roof inspection", "an aerial photography & video". */
export function withArticle(phrase: string): string {
  return `${/^[aeiou]/i.test(phrase.trim()) ? "an" : "a"} ${phrase}`;
}
