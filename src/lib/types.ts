export interface Pilot {
  id: string;
  created_at: string;
  country_code: string;
  business_name: string;
  contact_name: string;
  email: string;
  whatsapp_phone: string | null;
  city: string;
  postal_code: string;
  latitude: number;
  longitude: number;
  travel_radius_km: number | null;
  regulator_license_id: string;
  certification_level: string;
  has_commercial_insurance: boolean | null;
  specialties: string[];
  drone_models: string | null;
  portfolio_url: string | null;
  is_verified: boolean | null;
  is_pro: boolean | null;
  whatsapp_opt_in?: boolean | null;
  whatsapp_opt_in_at?: string | null;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  email_alerts_off_at?: string | null;
  auto_bid_weekly_cap?: number | null;
  /** Founders' launch deal: the 7-day window starts at the first job alert. */
  launch_offer_starts_at?: string | null;
  launch_offer_used_at?: string | null;
  /** Pro paid up front (launch deal) runs until this date. */
  pro_until?: string | null;
  /** Set when dispute strikes suspend the pilot. */
  suspended_at?: string | null;
  /** Short "about us" on the public profile (account-settings SQL). */
  bio?: string | null;
  /** Set when the pilot paused their own listing from Settings. */
  listing_paused_at?: string | null;
}

/** Columns of the public pilot_directory view (see supabase/schema.sql). */
export type PublicPilot = Pick<
  Pilot,
  | "id"
  | "created_at"
  | "country_code"
  | "business_name"
  | "city"
  | "travel_radius_km"
  | "certification_level"
  | "has_commercial_insurance"
  | "specialties"
  | "drone_models"
  | "portfolio_url"
  | "is_verified"
  | "is_pro"
>;

export const PUBLIC_PILOT_COLUMNS =
  "id, created_at, country_code, business_name, city, travel_radius_km, certification_level, has_commercial_insurance, specialties, drone_models, portfolio_url, is_verified, is_pro";

export interface JobBrief {
  id: string;
  created_at: string;
  country_code: string;
  client_name: string;
  client_email: string;
  client_phone: string | null;
  job_location_query: string;
  /** Null when a brief from outside the launch markets could not be geocoded. */
  latitude: number | null;
  longitude: number | null;
  service_slug: string;
  urgency: string;
  project_details: string | null;
  matched_pilot_ids: string[] | null;
  /** Job for credits: the pilot who is paid in credits for this job. */
  credit_job_pilot_id?: string | null;
  /** "collect": the client pays us and the pilot gets credits. "redo": a free redo for an unhappy client. "free": offered to pilots free for credits. */
  credit_job_kind?: "collect" | "redo" | "free" | null;
  credit_job_status?: "open" | "awaiting_payment" | "paid" | "assigned" | "done" | "cancelled" | null;
  credit_job_amount?: number | null;
  credit_job_credits?: number | null;
  credit_job_paid_at?: string | null;
  /**
   * Set when the client described the job in their own words instead of
   * picking a listed service. service_slug then holds the listed service the
   * job plainly is, or "custom" when it is not one of ours.
   */
  custom_title?: string | null;
  /** What the client decided from their dashboard (supabase/client-accounts-2026-12-04.sql). */
  client_status?: "open" | "hired" | "closed" | null;
  /** The quote the client chose. */
  hired_bid_id?: string | null;
  client_decided_at?: string | null;
}

/** A pilot's standing quote for one service (see supabase/schema.sql). */
export interface PilotBidRule {
  pilot_id: string;
  service_slug: string;
  is_active: boolean;
  price_from: number;
  price_to: number | null;
  /** Null means the pilot's travel radius is used. */
  max_distance_km: number | null;
  urgencies: string[];
  message: string | null;
  updated_at: string;
}

/** A quote on a job brief. Automatic bids come from a PilotBidRule. */
export interface Bid {
  id: string;
  created_at: string;
  brief_id: string;
  pilot_id: string;
  source: "auto" | "manual";
  price_from: number;
  price_to: number | null;
  currency: string;
  message: string | null;
  distance_km: number | null;
  credits_spent?: number;
}

/** What the client sees about a bid on the dispatch screen. No contact details. */
export interface PublicBid {
  pilotName: string;
  city: string;
  distanceKm: number | null;
  price: string;
  message: string | null;
  certification: string;
  insured: boolean;
  isPro: boolean;
}
