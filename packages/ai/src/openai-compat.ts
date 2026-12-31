import type { Api, Model } from "@earendil-works/pi-ai";

/**
 * What an OpenAI-compatible endpoint accepts on an assistant message. Some
 * hosts need a model's earlier reasoning sent back, and the strict ones refuse
 * a request that carries it.
 */

const ASSISTANT_REASONING_FIELDS = ["reasoning_content", "reasoning", "reasoning_text"] as const;

const STRICT_PROVIDER_SLUGS = new Set([
  "groq",
  "cerebras",
  "openai",
  "mistral",
  "xai",
  "grok",
  "anthropic",
  "google-ai-studio",
]);

const REASONING_REPLAY_FORMATS = new Set([
  "deepseek",
  "zai",
  "openrouter",
  "qwen",
  "qwen-chat-template",
  "chat-template",
  "baseten",
  "ant-ling",
]);

function parsedUrl(raw: string): URL | undefined {
  if (!URL.canParse(raw)) return undefined;
  return new URL(raw);
}

function hostMatches(host: string, suffix: string): boolean {
  return host === suffix || host.endsWith(`.${suffix}`);
}

function pathSegments(url: URL | undefined): string[] {
  return url ? url.pathname.toLowerCase().split("/").filter(Boolean) : [];
}

function modelPrefix(id: string): string {
  const slash = id.indexOf("/");
  return slash > 0 ? id.slice(0, slash).toLowerCase() : "";
}

function isStrictAssistantSchemaTarget(
  model: Pick<Model<Api>, "provider" | "baseUrl" | "id">,
): boolean {
  const provider = model.provider.toLowerCase();
  if (STRICT_PROVIDER_SLUGS.has(provider)) return true;
  const url = parsedUrl(model.baseUrl);
  const host = url?.hostname.toLowerCase() ?? "";
  if (
    hostMatches(host, "groq.com") ||
    hostMatches(host, "cerebras.ai") ||
    host === "api.openai.com" ||
    hostMatches(host, "mistral.ai") ||
    hostMatches(host, "x.ai") ||
    host === "generativelanguage.googleapis.com" ||
    host === "api.anthropic.com"
  ) {
    return true;
  }
  const segments = pathSegments(url);
  if (segments.some((segment) => STRICT_PROVIDER_SLUGS.has(segment))) return true;
  if (
    hostMatches(host, "gateway.ai.cloudflare.com") &&
    STRICT_PROVIDER_SLUGS.has(modelPrefix(model.id))
  ) {
    return true;
  }
  return false;
}

function isReasoningReplayHost(model: Pick<Model<Api>, "provider" | "baseUrl" | "id">): boolean {
  const provider = model.provider.toLowerCase();
  if (
    provider === "deepseek" ||
    provider === "zai" ||
    provider === "zai-coding-cn" ||
    provider === "moonshotai" ||
    provider === "moonshotai-cn" ||
    provider === "kimi-coding" ||
    provider === "openrouter" ||
    provider === "opencode" ||
    provider === "opencode-go" ||
    provider === "fireworks" ||
    provider === "xiaomi" ||
    provider === "cloudflare-workers-ai"
  ) {
    return true;
  }
  const url = parsedUrl(model.baseUrl);
  const host = url?.hostname.toLowerCase() ?? "";
  if (
    hostMatches(host, "deepseek.com") ||
    hostMatches(host, "z.ai") ||
    hostMatches(host, "bigmodel.cn") ||
    hostMatches(host, "moonshot.ai") ||
    hostMatches(host, "moonshot.cn") ||
    hostMatches(host, "openrouter.ai") ||
    hostMatches(host, "fireworks.ai") ||
    hostMatches(host, "opencode.ai") ||
    hostMatches(host, "chutes.ai") ||
    host === "api.cloudflare.com" ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host.endsWith(".local")
  ) {
    return true;
  }
  const prefix = modelPrefix(model.id);
  return prefix === "deepseek" || prefix === "workers-ai";
}

function compatOf(model: Model<Api>): Record<string, unknown> | undefined {
  const compat = (model as { compat?: unknown }).compat;
  return typeof compat === "object" && compat !== null
    ? (compat as Record<string, unknown>)
    : undefined;
}

export function supportsAssistantReasoningFields(model: Model<Api>): boolean {
  if (!model.reasoning) return false;
  if (isStrictAssistantSchemaTarget(model)) return false;
  const compat = compatOf(model);
  if (compat?.requiresReasoningContentOnAssistantMessages === true) return true;
  if (
    typeof compat?.thinkingFormat === "string" &&
    REASONING_REPLAY_FORMATS.has(compat.thinkingFormat)
  ) {
    return true;
  }
  return isReasoningReplayHost(model);
}

function stripAssistantFields(
  message: Record<string, unknown>,
  stripDetails: boolean,
): Record<string, unknown> | undefined {
  let dirty = false;
  for (const field of ASSISTANT_REASONING_FIELDS) {
    if (field in message) {
      dirty = true;
      break;
    }
  }
  if (!dirty && stripDetails && "reasoning_details" in message) dirty = true;
  if (!dirty) return undefined;
  const cleaned: Record<string, unknown> = { ...message };
  for (const field of ASSISTANT_REASONING_FIELDS) delete cleaned[field];
  if (stripDetails) delete cleaned.reasoning_details;
  return cleaned;
}

export function sanitizeOpenAICompletionsPayload(
  model: Model<Api>,
  payload: unknown,
  options: { forceStripReasoning?: boolean } = {},
): unknown {
  if (model.api !== "openai-completions") return payload;
  if (!options.forceStripReasoning && supportsAssistantReasoningFields(model)) return payload;
  if (typeof payload !== "object" || payload === null) return payload;
  const record = payload as Record<string, unknown>;
  if (!Array.isArray(record.messages)) return payload;
  const stripDetails = !model.reasoning || options.forceStripReasoning === true;
  let changed = false;
  const messages = record.messages.map((item) => {
    if (typeof item !== "object" || item === null) return item;
    const msg = item as Record<string, unknown>;
    if (msg.role !== "assistant") return item;
    const cleaned = stripAssistantFields(msg, stripDetails);
    if (!cleaned) return item;
    changed = true;
    return cleaned;
  });
  return changed ? { ...record, messages } : payload;
}
