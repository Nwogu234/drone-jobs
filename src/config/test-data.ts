/**
 * Test data made by outside testers (for example the Manus test protocol).
 *
 * Anything whose name starts with this prefix is kept apart from real users:
 * test pilots never appear in the public directory and never get real
 * clients' jobs, and test jobs only ever go to test pilots. That way a tester
 * can use the live site without anyone having to hide their data by hand.
 */
export const TEST_PREFIX = "TEST MANUS";

export function isTestName(name: string | null | undefined): boolean {
  return Boolean(name) && name!.trim().toUpperCase().startsWith(TEST_PREFIX);
}
