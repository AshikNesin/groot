import type { ChatApi } from "./kinds";
import { lastSegment } from "./util";

/**
 * The gateway's root. The Anthropic SDK adds `/v1/messages` to it and the
 * OpenAI one takes `<root>/v1`, so any of the URLs people paste is accepted.
 */
export function tinyAiGatewayRoot(baseUrl: string): string {
  return baseUrl
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/v1(?:\/(?:messages|chat\/completions|models))?$/, "")
    .replace(/\/+$/, "");
}

const isClaude = (modelId: string): boolean =>
  modelId.startsWith("anthropic/") || /(?:^|[.:])claude/i.test(lastSegment(modelId));

/**
 * Which of the gateway's APIs a model is called on. Claude's native one carries
 * PDFs, thinking and prompt caching. A gateway alias says nothing about the
 * model behind it, so discovery marks one that reaches Claude with
 * `compat.api: "anthropic-messages"`.
 */
export function tinyAiGatewayApi(
  modelId: string,
  compat: Record<string, unknown> | null = null,
): Extract<ChatApi, "anthropic-messages" | "openai-completions"> {
  if (compat?.api === "anthropic-messages" || compat?.api === "openai-completions") {
    return compat.api;
  }
  return isClaude(modelId) ? "anthropic-messages" : "openai-completions";
}

const MAX_APP_NAME = 100;

/** The header naming the calling app on the gateway's usage page. */
export function appNameHeaders(appName: string | undefined): Record<string, string> {
  const name = (appName ?? "")
    .replace(/[^\x20-\x7e]/g, "")
    .trim()
    .slice(0, MAX_APP_NAME)
    .trim();
  return name ? { "X-App-Name": name } : {};
}

const FORMATS = new Set(["openai", "anthropic", "gemini"]);

/**
 * Whether a `/v1/models` answer came from tiny-ai-gateway. It marks its own
 * routes `owned_by: "tiny-ai-gateway"`, and describes every provider model by
 * `format` and `upstream`, its name again, under the provider that owns it. No
 * other server answers either way. An empty list says nothing, so it is not one.
 */
export function isTinyAiGatewayList(entries: readonly Record<string, unknown>[]): boolean {
  return entries.some((entry) => {
    if (entry.owned_by === "tiny-ai-gateway") return true;
    const { id, upstream, owned_by: owner, format } = entry;
    return (
      typeof id === "string" &&
      typeof owner === "string" &&
      id === upstream &&
      id.startsWith(`${owner}/`) &&
      FORMATS.has(String(format))
    );
  });
}
