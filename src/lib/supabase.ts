import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

/** Private data must never land in Next's fetch cache, so every request skips it. */
const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });

/**
 * Server-only client for private data (pilot contact details, job briefs).
 * Never import this from a client component.
 *
 * Uses SUPABASE_SERVICE_ROLE_KEY when it is set. Otherwise it uses the public
 * key plus the SUPABASE_APP_SECRET header, which the database checks in its
 * row level security policies (see supabase/schema.sql).
 */
export function getServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    return createClient(url, serviceKey, { ...clientOptions, global: { fetch: noStoreFetch } });
  }

  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const appSecret = process.env.SUPABASE_APP_SECRET;
  if (url && publicKey && appSecret) {
    return createClient(url, publicKey, {
      ...clientOptions,
      global: { headers: { "x-app-secret": appSecret }, fetch: noStoreFetch },
    });
  }

  throw new ConfigError(
    "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and either SUPABASE_SERVICE_ROLE_KEY, or NEXT_PUBLIC_SUPABASE_ANON_KEY with SUPABASE_APP_SECRET.",
  );
}

/**
 * Public client. It can only read the pilot_directory view, which has no contact data.
 * Returns null when Supabase env vars are missing so pages can still render.
 */
export function getPublicClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  // No fetch cache: a pilot's new listing or portfolio item must show straight away.
  return createClient(url, key, { ...clientOptions, global: { fetch: noStoreFetch } });
}
