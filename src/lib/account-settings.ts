import type { SupabaseClient } from "@supabase/supabase-js";
import { del } from "@vercel/blob";
import { getMarket } from "@/config/markets";
import { isServiceSlug } from "@/config/services";
import { adminNotificationEmail, sendEmail } from "@/lib/email";
import { geocode } from "@/lib/geo";
import { isPortfolioConfigured } from "@/lib/portfolio";
import { cancelSubscriptionNow } from "@/lib/stripe";
import type { Pilot } from "@/lib/types";
import { cleanMultiline, cleanString, normalizePhone, normalizeUrl } from "@/lib/validation";

/**
 * Profile and settings pages for every account (9 December 2026).
 * Tables and columns: supabase/account-settings-2026-12-09.sql. Everything
 * here still works, with the new parts switched off, before that SQL is run.
 */

export const BIO_MAX = 600;
export const RADIUS_OPTIONS = [15, 25, 50, 75, 100, 150, 250, 500];
/** Where people write to change their sign-in email. */
export const SUPPORT_EMAIL = "dispatch@hireadrone.co";

export type AccountType = "pilot" | "client";

// ---------------------------------------------------------------------------
// Pilot profile
// ---------------------------------------------------------------------------

export interface PilotProfileUpdate {
  business_name: string;
  contact_name: string;
  whatsapp_phone: string | null;
  city: string;
  postal_code: string;
  travel_radius_km: number;
  regulator_license_id: string;
  certification_level: string;
  has_commercial_insurance: boolean;
  specialties: string[];
  drone_models: string | null;
  portfolio_url: string | null;
  bio: string | null;
  latitude?: number;
  longitude?: number;
}

export type ProfileCheck =
  | { ok: true; update: PilotProfileUpdate; locationChanged: boolean }
  | { ok: false; error: string; field?: string; status?: number };

/**
 * Checks a pilot's profile edits with the same rules as the join form, and
 * finds the new map point when the base moved.
 */
export async function checkPilotProfile(pilot: Pilot, body: Record<string, unknown>): Promise<ProfileCheck> {
  const market = getMarket(pilot.country_code);
  if (!market) return { ok: false, error: "Your country is not supported any more. Write to us.", status: 400 };

  const businessName = cleanString(body.business_name, 120);
  if (businessName.length < 2) return { ok: false, error: "Please enter your business name.", field: "business_name" };
  const contactName = cleanString(body.contact_name, 120);
  if (contactName.length < 2) return { ok: false, error: "Please enter your name.", field: "contact_name" };

  const rawPhone = cleanString(body.whatsapp_phone, 40);
  const phone = normalizePhone(rawPhone);
  if (rawPhone && !phone) {
    return { ok: false, error: "Please enter your WhatsApp number with the country code, or leave it blank.", field: "whatsapp_phone" };
  }

  const city = cleanString(body.city, 100);
  if (city.length < 2) return { ok: false, error: "Please enter your base city.", field: "city" };
  const postalCode = cleanString(body.postal_code, 40);
  if (postalCode.length < 2) {
    return { ok: false, error: `Please enter your ${market.postalCodeLabel.toLowerCase()}.`, field: "postal_code" };
  }

  const radius = Math.round(Number(body.travel_radius_km));
  const travelRadiusKm = Number.isFinite(radius) && radius > 0 ? Math.min(Math.max(radius, 5), 1000) : 50;

  const licenseId = cleanString(body.regulator_license_id, 80);
  if (licenseId.length < 3) return { ok: false, error: `Please enter your ${market.licenseLabel}.`, field: "regulator_license_id" };
  const certification = cleanString(body.certification_level, 120);
  if (!market.certificationLevels.includes(certification)) {
    return { ok: false, error: "Please choose your certification level.", field: "certification_level" };
  }
  if (body.has_commercial_insurance !== true) {
    return {
      ok: false,
      error: `Listed pilots must hold ${market.insurance}. Tick the box to confirm your cover.`,
      field: "has_commercial_insurance",
    };
  }

  const specialties = Array.isArray(body.specialties) ? Array.from(new Set(body.specialties.filter(isServiceSlug))) : [];
  if (specialties.length === 0) return { ok: false, error: "Please choose at least one service you offer.", field: "specialties" };

  const droneModels = cleanString(body.drone_models, 300);
  const rawPortfolio = cleanString(body.portfolio_url, 300);
  const portfolioUrl = normalizeUrl(rawPortfolio);
  if (rawPortfolio && !portfolioUrl) {
    return { ok: false, error: "Please enter a valid website link, or leave it blank.", field: "portfolio_url" };
  }
  const bio = cleanMultiline(body.bio, BIO_MAX + 50);
  if (bio.length > BIO_MAX) return { ok: false, error: `Keep the "about" text under ${BIO_MAX} characters.`, field: "bio" };
  // Contact details belong in quotes, not on the public profile, so clients
  // cannot skip the site and pilots cannot be scraped.
  if (/@|https?:\/\/|www\.|\+?\d[\d\s-]{8,}\d/i.test(bio)) {
    return {
      ok: false,
      error: "Leave phone numbers, emails and links out of the \"about\" text. Clients get your details when you quote.",
      field: "bio",
    };
  }

  const update: PilotProfileUpdate = {
    business_name: businessName,
    contact_name: contactName,
    whatsapp_phone: phone || null,
    city,
    postal_code: postalCode,
    travel_radius_km: travelRadiusKm,
    regulator_license_id: licenseId,
    certification_level: certification,
    has_commercial_insurance: true,
    specialties,
    drone_models: droneModels || null,
    portfolio_url: portfolioUrl || null,
    bio: bio || null,
  };

  const locationChanged =
    city.toLowerCase() !== (pilot.city ?? "").toLowerCase() ||
    postalCode.replace(/\s+/g, "").toLowerCase() !== (pilot.postal_code ?? "").replace(/\s+/g, "").toLowerCase();
  if (locationChanged) {
    const point = await geocode(market.code, postalCode, [`${postalCode}, ${city}`, city]);
    if (!point) {
      return {
        ok: false,
        error: `We could not find "${postalCode}, ${city}" in ${market.name}. Check the ${market.postalCodeLabel.toLowerCase()} and city.`,
        field: "postal_code",
        status: 422,
      };
    }
    update.latitude = point.latitude;
    update.longitude = point.longitude;
  }
  return { ok: true, update, locationChanged };
}

/** Plain-English list of what changed, for the owner's email. */
export function describeChanges(before: Pilot, after: PilotProfileUpdate): string[] {
  const labels: Partial<Record<keyof PilotProfileUpdate, string>> = {
    business_name: "Business name",
    contact_name: "Contact name",
    whatsapp_phone: "WhatsApp",
    city: "City",
    postal_code: "Postcode",
    travel_radius_km: "Travel radius (km)",
    regulator_license_id: "Licence ID",
    certification_level: "Certification",
    specialties: "Services",
    drone_models: "Drones",
    portfolio_url: "Website",
    bio: "About",
  };
  const lines: string[] = [];
  for (const [key, label] of Object.entries(labels) as [keyof PilotProfileUpdate, string][]) {
    const was = (before as unknown as Record<string, unknown>)[key];
    const now = after[key];
    const a = Array.isArray(was) ? [...was].sort().join(", ") : String(was ?? "");
    const b = Array.isArray(now) ? [...now].sort().join(", ") : String(now ?? "");
    if (a !== b) lines.push(`${label}: "${a || "(blank)"}" → "${b || "(blank)"}"`);
  }
  return lines;
}

/** True when the pilot paused their own listing (not hidden by the team or a dispute). */
export function listingState(pilot: Pilot): "live" | "paused" | "suspended" | "hidden" {
  if (pilot.suspended_at) return "suspended";
  if (pilot.is_verified !== false) return "live";
  return pilot.listing_paused_at ? "paused" : "hidden";
}

// ---------------------------------------------------------------------------
// Client email choices
// ---------------------------------------------------------------------------

export interface ClientEmailChoices {
  /** Each new quote by email. */
  quotes: boolean;
  /** "Have you chosen a pilot?" and "rate your pilot" reminders. */
  reminders: boolean;
}

/**
 * A client's email choices, by email address. Anyone without an account, or
 * any error (for example before the SQL is run), gets every email, as before.
 */
export async function clientEmailChoices(supabase: SupabaseClient, email: string): Promise<ClientEmailChoices> {
  try {
    const { data, error } = await supabase
      .from("client_accounts")
      .select("quote_emails_off_at, reminder_emails_off_at")
      .eq("email", email.trim().toLowerCase())
      .maybeSingle();
    if (error || !data) return { quotes: true, reminders: true };
    return { quotes: !data.quote_emails_off_at, reminders: !data.reminder_emails_off_at };
  } catch {
    return { quotes: true, reminders: true };
  }
}

// ---------------------------------------------------------------------------
// Close-my-account requests
// ---------------------------------------------------------------------------

export interface AccountRequest {
  id: string;
  created_at: string;
  account_type: AccountType;
  account_id: string;
  email: string;
  name: string | null;
  reason: string | null;
  status: "open" | "done" | "cancelled";
  done_at: string | null;
  done_by: string | null;
}

/** The account's open close-my-account request, if any. Null on any error. */
export async function openAccountRequest(
  supabase: SupabaseClient,
  type: AccountType,
  accountId: string,
): Promise<AccountRequest | null> {
  const { data, error } = await supabase
    .from("account_requests")
    .select("*")
    .eq("account_type", type)
    .eq("account_id", accountId)
    .eq("status", "open")
    .maybeSingle();
  if (error) return null;
  return (data as AccountRequest | null) ?? null;
}

/** Records a request to close the account and tells the owner by email. */
export async function requestAccountClosure(
  supabase: SupabaseClient,
  input: { type: AccountType; accountId: string; email: string; name: string | null; reason: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const existing = await openAccountRequest(supabase, input.type, input.accountId);
  if (existing) return { ok: true };
  const { error } = await supabase.from("account_requests").insert({
    account_type: input.type,
    account_id: input.accountId,
    email: input.email,
    name: input.name,
    reason: input.reason || null,
  });
  if (error && error.code !== "23505") {
    console.error("[account-requests] could not save", error.message);
    return { ok: false, error: `This is not switched on yet. Email ${SUPPORT_EMAIL} and we will close your account.` };
  }
  const note = adminNotificationEmail(`Account closure request (${input.type})`, [
    `${input.name || "Someone"} (${input.email}) asked to close their ${input.type} account and delete their data.`,
    input.reason ? `Reason: ${input.reason}` : "No reason given.",
    "UK GDPR: act within one month. Approve it in Admin > Settings > Account closure requests.",
  ]);
  if (note) await sendEmail(note).catch(() => null);
  return { ok: true };
}

export async function cancelAccountClosure(supabase: SupabaseClient, type: AccountType, accountId: string): Promise<boolean> {
  const { error } = await supabase
    .from("account_requests")
    .update({ status: "cancelled", done_at: new Date().toISOString(), done_by: "account holder" })
    .eq("account_type", type)
    .eq("account_id", accountId)
    .eq("status", "open");
  return !error;
}

/**
 * Approved deletion of a client: their account and sign-in links go, and
 * their name, email, phone, site address and job notes are removed from
 * their old requests. The requests themselves stay (anonymised) so pilots'
 * credit records still add up.
 */
export async function eraseClient(supabase: SupabaseClient, accountId: string): Promise<{ ok: boolean; error?: string }> {
  const { data: account, error } = await supabase.from("client_accounts").select("id, email").eq("id", accountId).maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (account) {
    const email = String(account.email);
    const { error: briefError } = await supabase
      .from("job_briefs")
      .update({
        client_name: "Deleted client",
        client_email: `deleted-${accountId.slice(0, 8)}@deleted.invalid`,
        client_phone: null,
        job_location_query: "(removed at the client's request)",
        project_details: null,
      })
      .eq("client_email", email);
    if (briefError) return { ok: false, error: briefError.message };
    await supabase.from("client_login_links").delete().eq("email", email);
    const { error: deleteError } = await supabase.from("client_accounts").delete().eq("id", accountId);
    if (deleteError) return { ok: false, error: deleteError.message };
  }
  return { ok: true };
}

/**
 * Approved closure of a pilot account: the listing comes down for good,
 * alerts stop, photos and videos are deleted, the private desk link stops
 * working and contact details are removed. Payment and credit records stay,
 * because UK tax law says to keep them for 6 years; they no longer name the person.
 */
export async function closePilot(supabase: SupabaseClient, pilotId: string): Promise<{ ok: boolean; error?: string }> {
  // A running Pro subscription must stop first, so they are never charged again.
  const { data: billing } = await supabase.from("pilots").select("stripe_subscription_id").eq("id", pilotId).maybeSingle();
  const subscriptionId = (billing?.stripe_subscription_id as string | null | undefined) ?? null;
  if (subscriptionId && !(await cancelSubscriptionNow(subscriptionId))) {
    return { ok: false, error: "Could not stop their Pro subscription in Stripe. Cancel it in Stripe, then approve again." };
  }
  // Photos and videos: delete the files, then the rows.
  const { data: media } = await supabase.from("pilot_media").select("url, thumb_url").eq("pilot_id", pilotId);
  const urls = ((media ?? []) as { url: string; thumb_url: string }[]).flatMap((m) => [m.url, m.thumb_url]);
  if (urls.length > 0 && isPortfolioConfigured()) {
    try {
      await del(urls);
    } catch (error) {
      console.error("[close-pilot] could not delete files", error);
    }
  }
  await supabase.from("pilot_media").delete().eq("pilot_id", pilotId);

  const { error } = await supabase
    .from("pilots")
    .update({
      is_verified: false,
      listing_paused_at: new Date().toISOString(),
      business_name: "Closed account",
      contact_name: "Closed account",
      email: `closed-${pilotId}@deleted.invalid`,
      whatsapp_phone: null,
      whatsapp_opt_in: false,
      email_alerts_off_at: new Date().toISOString(),
      regulator_license_id: "removed",
      drone_models: null,
      portfolio_url: null,
      bio: null,
      ...(subscriptionId ? { stripe_subscription_id: null, is_pro: false } : {}),
    })
    .eq("id", pilotId);
  if (error) return { ok: false, error: error.message };
  // Their private desk link stops working.
  await supabase.from("pilot_access").delete().eq("pilot_id", pilotId);
  await supabase.from("pilot_bid_rules").update({ is_active: false }).eq("pilot_id", pilotId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Download my data (UK GDPR right of access)
// ---------------------------------------------------------------------------

async function rows(supabase: SupabaseClient, table: string, column: string, value: string, columns = "*") {
  const { data, error } = await supabase.from(table).select(columns).eq(column, value).limit(1000);
  return error ? [] : data ?? [];
}

export async function pilotDataExport(supabase: SupabaseClient, pilot: Pilot): Promise<Record<string, unknown>> {
  const { stripe_customer_id: _c, stripe_subscription_id: _s, ...profile } = pilot;
  const [bids, rules, credits, media] = await Promise.all([
    rows(supabase, "bids", "pilot_id", pilot.id),
    rows(supabase, "pilot_bid_rules", "pilot_id", pilot.id),
    rows(supabase, "credit_ledger", "pilot_id", pilot.id),
    rows(supabase, "pilot_media", "pilot_id", pilot.id),
  ]);
  return {
    exported_at: new Date().toISOString(),
    about: "Everything Hire a Drone holds about your pilot account. Payment card details are held by Stripe, not by us.",
    profile,
    automatic_bid_settings: rules,
    quotes_sent: bids,
    credits: credits,
    photos_and_videos: media,
  };
}

export async function clientDataExport(
  supabase: SupabaseClient,
  account: { id: string; email: string } & Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const { session_version: _v, ...profile } = account;
  const briefs = await rows(
    supabase,
    "job_briefs",
    "client_email",
    account.email,
    "id, created_at, country_code, client_name, client_email, client_phone, job_location_query, service_slug, urgency, project_details, client_status, client_decided_at",
  );
  const ids = (briefs as unknown as { id: string }[]).map((b) => b.id);
  const { data: bids } = ids.length
    ? await supabase.from("bids").select("id, created_at, brief_id, price_from, price_to, currency, message").in("brief_id", ids)
    : { data: [] };
  return {
    exported_at: new Date().toISOString(),
    about: "Everything Hire a Drone holds about your client account and the jobs you sent.",
    account: profile,
    job_requests: briefs,
    quotes_received: bids ?? [],
  };
}

export function jsonDownload(data: unknown, filename: string): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
