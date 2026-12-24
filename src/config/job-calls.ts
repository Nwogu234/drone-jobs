/** Limits for the emails that tell pilots about found jobs near them (src/lib/job-calls.ts). */

/** A found job counts for this many days after it was posted... */
export const JOB_CALL_MAX_AGE_DAYS = 14;
/** ...or this many once its poster has said yes. */
export const JOB_CALL_AGREED_MAX_AGE_DAYS = 30;

/** Pilots without a profile have set no travel distance. This is about 50 miles. */
export const JOB_CALL_PROSPECT_RADIUS_KM = 80;

/**
 * Pilots without a profile are only written to between their first claim email
 * and the third one (day 11), which promises "we won't email again".
 */
export const JOB_CALL_PROSPECT_DAYS = { from: 3, to: 9 } as const;

/** Most job emails a day to pilots without a profile. Taken out of the claim campaigns' daily total. */
export const JOB_CALL_DAILY_LIMIT = 6;

/** Replies that arrived before this were already dealt with by hand, so they raise no alert. */
export const REPLY_ALERTS_SINCE = "2026-12-24T11:00:00Z";
export const REPLY_LOOKBACK_DAYS = 7;
export const REPLY_KEEP_DAYS = 90;

/**
 * Signed-up pilots here hear about found jobs anywhere in their country, not
 * only within their travel distance: there are few jobs and few pilots yet.
 */
export const JOB_CALL_WHOLE_COUNTRY: string[] = ["za"];
