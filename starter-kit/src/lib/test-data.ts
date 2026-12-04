import { TEST_PREFIX } from "@/config/kit";

/**
 * Outside testers (Manus, ChatGPT agent, a friend) use the LIVE site. Anything
 * whose name starts with TEST_PREFIX is kept apart from real users in code, so
 * nobody has to remember to hide test data by hand:
 *   - never shown in public lists or the sitemap,
 *   - never sent to real customers (test orders only reach test accounts),
 *   - easy to delete afterwards (see supabase/99-cleanup-test-data.sql).
 * Use isTestName() wherever the site lists, matches or emails people.
 */
export function isTestName(name: string | null | undefined): boolean {
  return Boolean(name) && name!.trim().toUpperCase().startsWith(TEST_PREFIX);
}
