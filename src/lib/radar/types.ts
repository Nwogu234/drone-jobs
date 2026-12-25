export type RadarSource = "reddit" | "bluesky" | "web" | "manual";
export type RadarStatus = "new" | "posted" | "skipped";

/** A public post as fetched from a source, before it is scored. */
export interface RawPost {
  source: RadarSource;
  externalId: string;
  url: string | null;
  author: string | null;
  title: string | null;
  body: string;
  postedAt: string | null;
  /** Found by a search around one of our signed-up pilots. */
  nearPilot?: boolean;
  /** Found by a search for public tenders. */
  tender?: boolean;
  /** The post's own text, when the server opened the link. */
  openedText?: string;
}

/** What the reply writer decided about a post. */
export interface Assessment {
  isRequest: boolean;
  confidence: number;
  serviceSlug: string | null;
  city: string | null;
  countryCode: string | null;
  reason: string;
  reply: string;
}

/** A row of public.radar_leads. */
export interface RadarLead {
  id: string;
  found_at: string;
  source: RadarSource;
  external_id: string;
  url: string | null;
  author: string | null;
  title: string | null;
  body: string;
  posted_at: string | null;
  confidence: number;
  service_slug: string | null;
  location: string | null;
  country_code: string | null;
  reason: string | null;
  draft_reply: string;
  quote_url: string | null;
  status: RadarStatus;
  assigned_to: string | null;
  handled_by: string | null;
  handled_at: string | null;
  reply_url: string | null;
  /** Follow-ups: when the posted comment was last checked for answers, how often, and how many answers we gave. */
  followup_at?: string | null;
  followup_count?: number;
  followup_answered?: number;
}
