import Anthropic from "@anthropic-ai/sdk";
import { AGENT_MODEL } from "@/config/agents";

let client: Anthropic | null = null;

export function hasAgentAi(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

function getClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 90_000 });
  return client;
}

/** Plain-text answer from Claude, or null when Claude is off or fails. */
export async function askClaude(options: {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
}): Promise<string | null> {
  const anthropic = getClient();
  if (!anthropic) return null;
  try {
    const response = await anthropic.messages.create({
      model: AGENT_MODEL,
      max_tokens: options.maxTokens ?? 4000,
      system: options.system,
      output_config: { effort: options.effort ?? "low" },
      messages: options.messages,
    });
    if (response.stop_reason === "refusal") return null;
    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    return text || null;
  } catch (error) {
    console.error("[agents] Claude call failed", error instanceof Error ? error.message : error);
    return null;
  }
}

/** JSON answer from Claude that matches the schema, or null. */
export async function askClaudeJson<T>(options: {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
  /** Set when the same long system prompt is sent often: repeats within 5 minutes cost about a tenth. */
  cacheSystem?: boolean;
}): Promise<T | null> {
  const anthropic = getClient();
  if (!anthropic) return null;
  try {
    const response = await anthropic.messages.create({
      model: AGENT_MODEL,
      max_tokens: options.maxTokens ?? 4000,
      system: options.cacheSystem
        ? [{ type: "text", text: options.system, cache_control: { type: "ephemeral" } }]
        : options.system,
      output_config: { effort: "low", format: { type: "json_schema", schema: options.schema } },
      messages: [{ role: "user", content: options.prompt }],
    });
    if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return null;
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return null;
    return JSON.parse(text.text) as T;
  } catch (error) {
    console.error("[agents] Claude JSON call failed", error instanceof Error ? error.message : error);
    return null;
  }
}
