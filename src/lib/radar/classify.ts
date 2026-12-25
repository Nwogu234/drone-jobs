import Anthropic from "@anthropic-ai/sdk";
import { MARKET_LIST, findCityByName } from "@/config/markets";
import { SERVICE_LIST, getService } from "@/config/services";
import { SITE, absoluteUrl } from "@/config/site";
import { DRONE_WORDS, REQUEST_WORDS } from "@/config/radar";
import type { Assessment, RawPost, RadarSource } from "@/lib/radar/types";

/**
 * Decides whether a public post is someone asking for a drone pilot, and
 * drafts a reply a person can post from their own account.
 *
 * Uses Claude when ANTHROPIC_API_KEY is set. Without it, a simple keyword
 * check and a template reply are used, so the queue still works.
 */

export const QUOTE_LINK = "{QUOTE_LINK}";

const MODEL = process.env.RADAR_MODEL || "claude-opus-5-5";

const SERVICE_SLUGS = SERVICE_LIST.map((s) => s.slug);

const SYSTEM_PROMPT = `You help ${SITE.name}, a marketplace that matches people with licensed, insured local drone pilots. Clients post one brief for free and get quotes from nearby pilots. Services: ${SERVICE_LIST.map((s) => `${s.slug} (${s.shortName})`).join(", ")}.

You read one public social media post and decide whether its author is asking for someone to do drone work for them (a client looking to hire, get quotes, or get a recommendation). Pilots looking for work, people buying or flying their own drone, news, ads, jokes and general chat are not requests.

If it is a request, draft a reply that a real person on our team will post from their own account. Rules for the reply:
- Answer what they actually asked first, in a friendly, plain, human way, like a helpful local who knows the drone world. Mention one useful tip when it fits (for example asking the pilot for their licence and insurance, or what to put in the brief).
- Be honest about who is replying: say once, briefly, that we run ${SITE.name}, which matches people with licensed local drone pilots.
- End with the link placeholder ${QUOTE_LINK} on its own, introduced naturally (for example "You can get quotes here:").
- 40 to 90 words. No hashtags. No more than one emoji. No hard sell, no urgency tricks, no made-up claims, prices or reviews.
- Write in the language of the post.

A request whose date (or any date or event it mentions) is more than about a month before today is stale: treat it as not a request.

When the post is marked as a page from a tender site, judge the tender instead. It is a request only when a buyer wants someone to fly a drone for them (inspection, survey, mapping, filming, spraying) and it can still be answered: its closing date is today or later, or no closing date is shown. Closed or awarded tenders, lists of many tenders, buying drones or software, pilot training, and security guarding are not requests. For an open one, reply is a note to our team, not a comment to post: the buyer, the work, the place, the closing date (or that none is shown), and any licence, insurance or registration it asks for, using only what the text states.

If it is not a request, set reply to an empty string.

confidence is 0-100: how sure you are the author wants to hire or be recommended someone for drone work now. service is the closest service slug or "other". city is the town or city the work is in, or "" if unknown. country_code is the ISO 3166-1 alpha-2 code (lowercase) of where the work is, or "" if unknown. reason is one short sentence for the team.`;

const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    is_request: { type: "boolean" },
    confidence: { type: "integer" },
    service: { type: "string", enum: [...SERVICE_SLUGS, "other"] },
    city: { type: "string" },
    country_code: { type: "string" },
    reason: { type: "string" },
    reply: { type: "string" },
  },
  required: ["is_request", "confidence", "service", "city", "country_code", "reason", "reply"],
  additionalProperties: false,
} as const;

let client: Anthropic | null = null;
function getClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 45_000 });
  return client;
}

export function hasWriter(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

function postText(post: RawPost): string {
  const parts = [
    `Source: ${post.source}${post.author ? ` (${post.author})` : ""}`,
    post.tender ? "This is a page from a tender site, not a social media post." : null,
    post.postedAt ? `Posted: ${post.postedAt}` : null,
    `Today: ${new Date().toISOString().slice(0, 10)}`,
    post.title ? `Title: ${post.title}` : null,
    post.openedText
      ? `Text of the post itself (our server opened the link; judge this, not the title): ${post.openedText.slice(0, 4000)}`
      : `Text: ${post.body.slice(0, 4000)}`,
    // The two can come from different posts, so a mismatch alone does not make a clear request false.
    post.source === "web" && !post.openedText
      ? "Note: a search engine gave this title and text, and they can come from different posts. If the title clearly asks for drone work and only the text does not fit, treat it as a request with confidence 50 to 60 and say in reason that the post must be opened first."
      : null,
  ];
  return parts.filter(Boolean).join("\n");
}

async function assessWithClaude(post: RawPost, flaggedByPerson: boolean): Promise<Assessment | null> {
  const anthropic = getClient();
  if (!anthropic) return null;
  const note = flaggedByPerson
    ? "\n\nA person on our team pasted this post because they think it is a job request. Draft the reply unless it clearly is not."
    : "";
  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 4000,
    system: SYSTEM_PROMPT,
    output_config: { effort: "low", format: { type: "json_schema", schema: OUTPUT_SCHEMA } },
    messages: [{ role: "user", content: `<post>\n${postText(post)}\n</post>${note}` }],
  });
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return null;
  const text = response.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") return null;
  const parsed = JSON.parse(text.text) as {
    is_request: boolean;
    confidence: number;
    service: string;
    city: string;
    country_code: string;
    reason: string;
    reply: string;
  };
  return {
    isRequest: Boolean(parsed.is_request),
    confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0))),
    serviceSlug: getService(parsed.service) ? parsed.service : null,
    city: parsed.city?.trim() || null,
    countryCode: /^[a-z]{2}$/i.test(parsed.country_code ?? "") ? parsed.country_code.toLowerCase() : null,
    reason: parsed.reason ?? "",
    reply: parsed.reply ?? "",
  };
}

// ---------------------------------------------------------------------------
// Fallback without Claude
// ---------------------------------------------------------------------------

const SERVICE_HINTS: [RegExp, string][] = [
  [/\broof|gutter|chimney|tiles?\b/i, "roof-inspection"],
  [/\bthermal|solar|panel|heat loss\b/i, "thermal-solar"],
  [/\bconstruction|site progress|build(ing)? site\b/i, "construction-progress"],
  [/\blidar|topograph|survey|mapping|ortho\b/i, "lidar-topographic"],
  [/\bphoto|video|footage|wedding|property|real estate|estate agent|event\b/i, "aerial-photography"],
];

function assessWithKeywords(post: RawPost, flaggedByPerson: boolean): Assessment {
  const text = `${post.title ?? ""} ${post.body}`;
  const drone = DRONE_WORDS.test(text);
  const request = REQUEST_WORDS.test(text);
  const confidence = flaggedByPerson ? 70 : drone && request ? 55 : drone || request ? 30 : 5;
  const serviceSlug = SERVICE_HINTS.find(([pattern]) => pattern.test(text))?.[1] ?? null;
  const service = serviceSlug ? getService(serviceSlug)?.shortName.toLowerCase() : "drone work";
  return {
    isRequest: confidence >= 50,
    confidence,
    serviceSlug,
    city: null,
    countryCode: null,
    reason: "Keyword match only (the reply writer is not switched on yet). Check before posting.",
    reply:
      confidence >= 50
        ? `Hi! For ${service}, it's worth asking any pilot for their licence and commercial insurance before they fly, and sharing the exact address and what you need captured so quotes are accurate. I run ${SITE.name}, which matches people with licensed local drone pilots. You can post your job once for free and get quotes here: ${QUOTE_LINK}`
        : "",
  };
}

// ---------------------------------------------------------------------------

/** The best page to send someone to: the city + service page when we know both. */
export function quoteUrlFor(assessment: Pick<Assessment, "serviceSlug" | "city" | "countryCode">, source: RadarSource): string {
  const market = MARKET_LIST.find((m) => m.isoCode === assessment.countryCode || m.code === assessment.countryCode);
  const city = market && assessment.city ? findCityByName(market, assessment.city) : undefined;
  let path = "/";
  if (market && city && assessment.serviceSlug) path = `/${market.code}/${city.slug}/${assessment.serviceSlug}`;
  else if (market && city) path = `/${market.code}/${city.slug}`;
  else if (market) path = `/${market.code}`;
  const params = new URLSearchParams({
    utm_source: source,
    utm_medium: "social_reply",
    utm_campaign: "job_radar",
  });
  return `${absoluteUrl(path)}?${params}`;
}

export function fillQuoteLink(reply: string, quoteUrl: string): string {
  if (!reply) return reply;
  return reply.includes(QUOTE_LINK) ? reply.split(QUOTE_LINK).join(quoteUrl) : `${reply.trim()}\n\n${quoteUrl}`;
}

export async function assessPost(post: RawPost, flaggedByPerson = false): Promise<Assessment> {
  try {
    const result = await assessWithClaude(post, flaggedByPerson);
    if (result) return result;
  } catch (error) {
    console.error("Job Radar reply writer failed", error instanceof Error ? error.message : error);
  }
  // The keyword check cannot tell an open tender from a closed one.
  if (post.tender) {
    return { isRequest: false, confidence: 0, serviceSlug: null, city: null, countryCode: null, reason: "Tender not read: the reply writer did not answer.", reply: "" };
  }
  return assessWithKeywords(post, flaggedByPerson);
}
