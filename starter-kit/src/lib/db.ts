import { neon, neonConfig, type NeonQueryFunction } from "@neondatabase/serverless";

/**
 * The database (Neon Postgres), for server code only. Never import this from a
 * "use client" component.
 *
 * Security model (replaces Supabase's public key + row level security):
 *  - Only the website's server talks to the database. There is no public
 *    database key in any web page, and Neon's Data API stays switched off.
 *  - DATABASE_URL logs in as `app_user`, a role made by sql/02-app-role.sql
 *    with only the rights the site needs: it cannot drop or create tables,
 *    cannot delete customers, and can only ADD rows to the credit ledger.
 *  - The owner role (neondb_owner) is used only in Neon's SQL Editor for setup.
 *
 * Usage: const rows = await sql()`select id from accounts where email = ${email}`;
 * Values passed with ${...} are sent separately from the SQL text, so they can
 * never change the query (no SQL injection). Never build SQL by joining strings.
 */

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

let client: NeonQueryFunction<false, false> | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function sql(): NeonQueryFunction<false, false> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new ConfigError("DATABASE_URL is not set. Copy the app_user connection string from Neon into Vercel.");
  // NEON_FETCH_ENDPOINT only points tests at a local copy of the database. Never set it in production.
  const testEndpoint = process.env.NEON_FETCH_ENDPOINT;
  if (testEndpoint) neonConfig.fetchEndpoint = () => testEndpoint;
  // Private data must never land in Next's fetch cache.
  client ??= neon(url, { fetchOptions: { cache: "no-store" } });
  return client;
}

/** Postgres error 23505: a unique rule stopped a repeat (for example the same Stripe payment twice). */
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";
}
