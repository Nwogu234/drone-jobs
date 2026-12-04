/**
 * Small in-memory rate limiter for the public form endpoints (forms, checkout). It works per
 * server instance, which is enough to slow down scripted abuse of the forms.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 5000) {
      buckets.forEach((value, k) => {
        if (value.resetAt <= now) buckets.delete(k);
      });
    }
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

/**
 * The visitor's address. On Vercel, x-real-ip is set by the platform and
 * cannot be faked by the visitor, so it is read first.
 */
export function clientIp(request: Request): string {
  const real = request.headers.get("x-real-ip");
  if (real) return real.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return "unknown";
}

/**
 * A limit shared by every server instance (Hire a Drone F36), for things that
 * cost money or guard a password: admin sign-in and AI calls. Uses the
 * database; if that is not reachable it falls back to this instance's own limit.
 */
export async function sharedRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  if (!rateLimit(key, limit, windowMs)) return false;
  try {
    const { sql } = await import("@/lib/db");
    const rows = await sql()`select hit_rate_limit(${key.slice(0, 200)}, ${limit}, ${Math.ceil(windowMs / 1000)}) as ok`;
    return rows[0]?.ok !== false;
  } catch {
    return true;
  }
}
