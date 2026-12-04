import { indexNowKey } from "@/lib/indexnow";

export const dynamic = "force-dynamic";

/** IndexNow search engines fetch this to confirm we own the site. The key is public by design. */
export function GET() {
  const key = indexNowKey();
  return new Response(key ?? "", { status: key ? 200 : 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
