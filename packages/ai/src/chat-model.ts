import type { Api, Model } from "@earendil-works/pi-ai";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { wrapAnthropicDocumentApi } from "./anthropic-documents";
import type { ModelRow } from "./config";
import type { ChatApi } from "./kinds";
import { wrapOpenAICompletionsApi } from "./openai-recovery";

/** How one of an account's model rows becomes a pi-ai model, for every kind of provider. */

export const safeOpenAICompletionsApi = () => wrapOpenAICompletionsApi(openAICompletionsApi());
export const documentAnthropicApi = () => wrapAnthropicDocumentApi(anthropicMessagesApi());

export const ANTHROPIC_PREFIX = "anthropic/";

const ZERO_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

export function chatModel(
  row: ModelRow,
  providerId: string,
  api: ChatApi,
  baseUrl: string,
  base?: Model<Api>,
): Model<Api> {
  return {
    ...base,
    id: row.upstreamId,
    name: row.name,
    api,
    provider: providerId,
    baseUrl,
    reasoning: row.reasoning,
    input: row.imageInput ? ["text", "image"] : ["text"],
    contextWindow: row.contextWindow,
    maxTokens: row.maxOutputTokens,
    cost: base?.cost ?? ZERO_COST,
    ...(row.compat ? { compat: { ...base?.compat, ...row.compat } } : {}),
    ...thinkingMap(base, row.compat),
  } as Model<Api>;
}

function thinkingMap(base: Model<Api> | undefined, compat: Record<string, unknown> | null) {
  const adaptive =
    compat?.forceAdaptiveThinking === true ||
    (base?.compat as { forceAdaptiveThinking?: boolean } | undefined)?.forceAdaptiveThinking;
  return adaptive ? { thinkingLevelMap: { ...base?.thinkingLevelMap, off: null } } : {};
}
