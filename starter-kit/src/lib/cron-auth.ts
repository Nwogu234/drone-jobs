/**
 * Vercel Cron sends "Authorization: Bearer <CRON_SECRET>". Every /api/cron
 * route must check it first, or anyone could trigger the daily jobs.
 */
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}
