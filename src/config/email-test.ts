/** Rules for the A/B test of the first email to pilots (src/lib/email-test.ts). */

/** Pilots join only while the job near them is this fresh: the email says "in the last two weeks". */
export const EMAIL_TEST_MAX_JOB_AGE_DAYS = 12;

/** This many claims against none is a clear answer (about a 3% chance of being luck with equal groups). */
export const EMAIL_TEST_CLEAR_CLAIMS = 6;

/** Pilots per version needed to tell 1% claiming from 5% (80% power, 5% significance). */
export const EMAIL_TEST_FULL_SIZE = 280;
