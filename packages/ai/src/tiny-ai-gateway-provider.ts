import type { Api, Model } from "@earendil-works/pi-ai";
import { createProvider, type Provider } from "@earendil-works/pi-ai/models";
import { ANTHROPIC_CATALOG } from "./catalogs";
import { chatModel, documentAnthropicApi, safeOpenAICompletionsApi } from "./chat-model";
import type { CredentialResolver, ModelRow, ProviderAccount } from "./config";
import { appNameHeaders, tinyAiGatewayApi, tinyAiGatewayRoot } from "./tiny-ai-gateway";
import { lastSegment } from "./util";

/** The pi-ai provider for a tiny-ai-gateway account. `tiny-ai-gateway.ts` holds what discovery shares. */

/**
 * What the gateway's chat completions accept: it speaks the plain OpenAI shape
 * to every provider behind it, so pi-ai must not guess from its hostname.
 */
function tinyAiGatewayCompat(modelId: string, reasoning: boolean) {
  // A gateway may list a GPT model under any provider's name. The open-weight
  // gpt-oss models run on servers that take the older field.
  const openai = /^(?:gpt-(?!oss)|o\d)/.test(lastSegment(modelId));
  return {
    supportsStore: false,
    supportsDeveloperRole: false,
    supportsReasoningEffort: reasoning,
    supportsUsageInStreaming: true,
    supportsStrictMode: false,
    thinkingFormat: "openai",
    maxTokensField: openai ? "max_completion_tokens" : "max_tokens",
  };
}

function tinyAiGatewayModel(row: ModelRow, providerId: string, root: string): Model<Api> {
  const { api: _api, ...compat } = row.compat ?? {};
  return tinyAiGatewayApi(row.upstreamId, row.compat) === "anthropic-messages"
    ? chatModel(
        { ...row, compat },
        providerId,
        "anthropic-messages",
        root,
        ANTHROPIC_CATALOG.get(lastSegment(row.upstreamId)),
      )
    : chatModel(
        { ...row, compat: { ...tinyAiGatewayCompat(row.upstreamId, row.reasoning), ...compat } },
        providerId,
        "openai-completions",
        `${root}/v1`,
      );
}

/**
 * The gateway checks any key it is sent and never falls back to the caller's
 * network identity, so an account without one sends no auth header at all.
 */
export function tinyAiGatewayProvider(
  account: ProviderAccount,
  rows: readonly ModelRow[],
  credentials: CredentialResolver,
  appName: string | undefined,
): Provider | undefined {
  const root = tinyAiGatewayRoot(account.baseUrl ?? "");
  if (!root) return undefined;
  const saved = account.settings.appName;
  const headers = appNameHeaders(appName ?? (typeof saved === "string" ? saved : undefined));
  return createProvider({
    id: account.id,
    name: account.name,
    baseUrl: root,
    auth: {
      apiKey: {
        name: "tiny-ai-gateway key",
        resolve: async ({ signal }: { signal: AbortSignal }) => {
          if (!account.hasCredential) {
            return {
              auth: {
                apiKey: "unused",
                headers: { ...headers, Authorization: null, "x-api-key": null },
              },
              source: "none",
            };
          }
          const key = await credentials.resolve(account.id, signal);
          return key ? { auth: { apiKey: key, headers }, source: "vault" } : undefined;
        },
      },
    },
    models: rows
      .filter((row) => row.type === "chat")
      .map((row) => tinyAiGatewayModel(row, account.id, root)),
    api: {
      "anthropic-messages": documentAnthropicApi(),
      "openai-completions": safeOpenAICompletionsApi(),
    },
  }) as Provider;
}
