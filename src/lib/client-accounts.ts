import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { absoluteUrl } from "@/config/site";
import { setActor } from "@/lib/actor";
import { hashToken, isTokenShape } from "@/lib/bids";
import { linkSecret } from "@/lib/credits";
import { getServiceClient } from "@/lib/supabase";
import type { Bid, JobBrief, Pilot } from "@/lib/types";
import { loadClientPapers, type ClientPapers } from "@/lib/papers";
import { loadPortfolios, type PortfolioItem } from "@/lib/portfolio";

/**
 * Client accounts. A client signs in with a private link emailed to them (no
 * password). The link sets a signed cookie; the account is found by email, and
 * every request ever sent with that email shows on the dashboard.
 * Tables: supabase/client-accounts-2026-12-04.sql.
 */

export const CLIENT_COOKIE = "hd_client";
/** How long a signed-in browser stays signed in. */
export const CLIENT_SESSION_DAYS = 60;
/** A link in a job email works for this long, so a client can come back to it. */
export const JOB_EMAIL_LINK_DAYS = 30;
/** A link asked for on the sign-in page works for this long. */
export const SIGN_IN_LINK_HOURS = 24;

export interface ClientAccount {
  id: string;
  created_at: string;
  email: string;
  name: string | null;
  phone: string | null;
  session_version: number;
  last_seen_at: string | null;
}

export type ClientStatus = "open" | "hired" | "closed";

// ---------------------------------------------------------------------------
// Sign-in links
// ---------------------------------------------------------------------------

/** The page a sign-in link opens. */
export function clientLinkUrl(token: string): string {
  return absoluteUrl(`/account/open/${token}`);
}

/**
 * Creates a private sign-in link for an email address. Before the client
 * accounts SQL has been run this fails, so callers that only add the link to
 * another email use `dashboardLinkFor`, which never throws.
 */
export async function issueClientLink(
  supabase: SupabaseClient,
  email: string,
  validForMs: number,
): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  const { error } = await supabase.from("client_login_links").insert({
    token_sha256: hashToken(token),
    email: email.toLowerCase(),
    expires_at: new Date(Date.now() + validForMs).toISOString(),
  });
  if (error) throw new Error(error.message);
  return token;
}

/**
 * The dashboard link to put in a job email: a private sign-in link when it can
 * be made, otherwise the plain sign-in page. Never throws, so a job email is
 * never lost because of it.
 */
export async function dashboardLinkFor(supabase: SupabaseClient, email: string): Promise<string> {
  try {
    const token = await issueClientLink(supabase, email, JOB_EMAIL_LINK_DAYS * 24 * 60 * 60 * 1000);
    return clientLinkUrl(token);
  } catch (error) {
    console.error("[client-accounts] could not make a dashboard link", error instanceof Error ? error.message : error);
    return absoluteUrl(`/account?email=${encodeURIComponent(email)}`);
  }
}

/**
 * Opens a sign-in link: checks it, creates the account the first time (filled
 * in from the client's latest request) and returns it. Null for an unknown or
 * expired link.
 */
export async function redeemClientLink(
  supabase: SupabaseClient,
  token: string,
): Promise<{ account: ClientAccount; isNew: boolean } | null> {
  if (!isTokenShape(token)) return null;
  const { data: link, error } = await supabase
    .from("client_login_links")
    .select("email, expires_at")
    .eq("token_sha256", hashToken(token))
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!link || Date.parse(link.expires_at as string) <= Date.now()) return null;
  const email = String(link.email);

  await supabase
    .from("client_login_links")
    .update({ last_used_at: new Date().toISOString() })
    .eq("token_sha256", hashToken(token));

  const existing = await accountByEmail(supabase, email);
  if (existing) return { account: existing, isNew: false };

  // First visit: fill the account in from the latest request.
  const { data: latest } = await supabase
    .from("job_briefs")
    .select("client_name, client_phone")
    .eq("client_email", email)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data: created, error: insertError } = await supabase
    .from("client_accounts")
    .insert({ email, name: latest?.client_name ?? null, phone: latest?.client_phone ?? null })
    .select("*")
    .single();
  if (insertError?.code === "23505") {
    // Opened twice at once: the other request made it.
    const again = await accountByEmail(supabase, email);
    return again ? { account: again, isNew: false } : null;
  }
  if (insertError) throw new Error(insertError.message);
  return { account: created as ClientAccount, isNew: true };
}

export async function accountByEmail(supabase: SupabaseClient, email: string): Promise<ClientAccount | null> {
  const { data, error } = await supabase
    .from("client_accounts")
    .select("*")
    .eq("email", email.toLowerCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as ClientAccount | null) ?? null;
}

/** True when this email has sent at least one request or already has an account. */
export async function isKnownClient(supabase: SupabaseClient, email: string): Promise<boolean> {
  const [{ count }, account] = await Promise.all([
    supabase.from("job_briefs").select("id", { count: "exact", head: true }).eq("client_email", email),
    accountByEmail(supabase, email),
  ]);
  return (count ?? 0) > 0 || account !== null;
}

// ---------------------------------------------------------------------------
// Session cookie
// ---------------------------------------------------------------------------

interface SessionPayload {
  /** client_accounts.id */
  c: string;
  /** session_version */
  v: number;
  /** expiry, unix seconds */
  e: number;
}

function sign(body: string): string {
  return createHmac("sha256", linkSecret()).update("client-session-v1").update(body).digest("base64url");
}

export function sessionCookieValue(account: Pick<ClientAccount, "id" | "session_version">): string {
  const payload: SessionPayload = {
    c: account.id,
    v: account.session_version,
    e: Math.floor(Date.now() / 1000) + CLIENT_SESSION_DAYS * 24 * 60 * 60,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: CLIENT_SESSION_DAYS * 24 * 60 * 60,
};

function readSession(raw: string | undefined): SessionPayload | null {
  if (!raw) return null;
  const [body, signature] = raw.split(".");
  if (!body || !signature) return null;
  let expected: string;
  try {
    expected = sign(body);
  } catch {
    return null;
  }
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (typeof payload.c !== "string" || typeof payload.v !== "number" || typeof payload.e !== "number") return null;
    if (payload.e * 1000 <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/** The signed-in client, or null. Server components and route handlers only. */
export async function currentClient(supabase?: SupabaseClient): Promise<ClientAccount | null> {
  const session = readSession(cookies().get(CLIENT_COOKIE)?.value);
  if (!session) return null;
  const db = supabase ?? getServiceClient();
  const { data, error } = await db.from("client_accounts").select("*").eq("id", session.c).maybeSingle();
  if (error || !data) return null;
  const account = data as ClientAccount;
  if (account.session_version !== session.v) return null;
  setActor({ type: "client", id: account.id, name: "Client" });
  return account;
}

/**
 * A change from the dashboard must come from this site. The cookie is already
 * SameSite=Lax; this also refuses a cross-site form post.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Dashboard data
// ---------------------------------------------------------------------------

export type ClientBrief = Pick<
  JobBrief,
  | "id"
  | "created_at"
  | "country_code"
  | "job_location_query"
  | "service_slug"
  | "urgency"
  | "project_details"
  | "custom_title"
> & {
  client_status: ClientStatus;
  hired_bid_id: string | null;
  client_decided_at: string | null;
};

/** What the client sees about one quote, with the pilot's public profile. */
export interface ClientQuote {
  id: string;
  createdAt: string;
  priceFrom: number;
  priceTo: number | null;
  currency: string;
  message: string | null;
  distanceKm: number | null;
  automatic: boolean;
  pilot: {
    id: string;
    businessName: string;
    city: string;
    certification: string;
    insured: boolean;
    isPro: boolean;
    portfolioUrl: string | null;
    droneModels: string | null;
    /** Watermarked photos and video from the pilot's profile (verified pilots only). */
    work: { count: number; thumbs: { url: string; video: boolean }[] };
    /** Certificate and insurance details the pilot chose to add, if any. */
    papers: ClientPapers | null;
    /** Contact details: the pilot already has the client's, by quoting. */
    email: string;
    phone: string | null;
  };
}

const BRIEF_COLUMNS =
  "id, created_at, country_code, job_location_query, service_slug, urgency, project_details, custom_title, client_status, hired_bid_id, client_decided_at";

export async function loadClientDashboard(
  supabase: SupabaseClient,
  email: string,
): Promise<{ briefs: ClientBrief[]; quotes: Map<string, ClientQuote[]> }> {
  const { data: briefRows, error } = await supabase
    .from("job_briefs")
    .select(BRIEF_COLUMNS)
    .eq("client_email", email)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  const briefs = (briefRows ?? []) as unknown as ClientBrief[];
  const quotes = new Map<string, ClientQuote[]>();
  if (briefs.length === 0) return { briefs, quotes };

  const { data: bidRows, error: bidError } = await supabase
    .from("bids")
    .select("id, created_at, brief_id, pilot_id, source, price_from, price_to, currency, message, distance_km")
    .in(
      "brief_id",
      briefs.map((b) => b.id),
    );
  if (bidError) throw new Error(bidError.message);
  const bids = (bidRows ?? []) as Bid[];
  const pilotIds = Array.from(new Set(bids.map((b) => b.pilot_id)));
  const pilots = new Map<string, Pilot>();
  if (pilotIds.length > 0) {
    const { data: pilotRows, error: pilotError } = await supabase
      .from("pilots")
      .select(
        "id, business_name, city, certification_level, has_commercial_insurance, is_pro, portfolio_url, drone_models, email, whatsapp_phone",
      )
      .in("id", pilotIds);
    if (pilotError) throw new Error(pilotError.message);
    for (const p of (pilotRows ?? []) as Pilot[]) pilots.set(p.id, p);
  }
  const [portfolios, papers] = await Promise.all([
    loadPortfolios(supabase, pilotIds).catch(() => new Map<string, PortfolioItem[]>()),
    loadClientPapers(supabase, pilotIds).catch(() => new Map<string, ClientPapers>()),
  ]);
  for (const bid of bids) {
    const pilot = pilots.get(bid.pilot_id);
    if (!pilot) continue;
    const list = quotes.get(bid.brief_id) ?? [];
    list.push({
      id: bid.id,
      createdAt: bid.created_at,
      priceFrom: bid.price_from,
      priceTo: bid.price_to,
      currency: bid.currency,
      message: bid.message,
      distanceKm: bid.distance_km === null ? null : Math.round(bid.distance_km),
      automatic: bid.source === "auto",
      pilot: {
        id: pilot.id,
        businessName: pilot.business_name,
        city: pilot.city,
        certification: pilot.certification_level,
        insured: Boolean(pilot.has_commercial_insurance),
        isPro: Boolean(pilot.is_pro),
        portfolioUrl: pilot.portfolio_url,
        droneModels: pilot.drone_models,
        work: {
          count: portfolios.get(pilot.id)?.length ?? 0,
          thumbs: (portfolios.get(pilot.id) ?? []).slice(0, 3).map((i) => ({ url: i.thumb_url, video: i.kind === "video" })),
        },
        papers: papers.get(pilot.id) ?? null,
        email: pilot.email,
        phone: pilot.whatsapp_phone ?? null,
      },
    });
    quotes.set(bid.brief_id, list);
  }
  // Cheapest first, then nearest: the order a client compares in.
  quotes.forEach((list) =>
    list.sort(
      (a, b) =>
        a.priceFrom - b.priceFrom ||
        (a.distanceKm ?? Number.MAX_SAFE_INTEGER) - (b.distanceKm ?? Number.MAX_SAFE_INTEGER),
    ),
  );
  return { briefs, quotes };
}
