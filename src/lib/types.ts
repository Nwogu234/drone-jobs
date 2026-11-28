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
  /**
   * Set when the client described the job in their own words instead of
   * picking a listed service. service_slug then holds the listed service the
   * job plainly is, or "custom" when it is not one of ours.
   */
  custom_title?: string | null;
}
