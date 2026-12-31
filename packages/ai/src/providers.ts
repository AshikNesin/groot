import { googleGenerativeAIApi } from "@earendil-works/pi-ai/api/google-generative-ai.lazy";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { openAIResponsesApi } from "@earendil-works/pi-ai/api/openai-responses.lazy";
import { createProvider, type Provider } from "@earendil-works/pi-ai/models";
import {
  ANTHROPIC_PREFIX,
  chatModel,
  documentAnthropicApi,
  safeOpenAICompletionsApi,
} from "./chat-model";
import type { CredentialResolver, ModelConfig, ModelRow, ProviderAccount } from "./config";
import { gatewayModelRoute, gatewayProviders, gatewayRouteProvider } from "./gateway";
import { kindSpec, type ChatApi, type ExtraKinds } from "./kinds";
import { tinyAiGatewayProvider } from "./tiny-ai-gateway-provider";
import { trimSlash } from "./util";

/** An empty pi-ai registry: `setProvider` each of `buildProviders`' results on it. */
export { createModels } from "@earendil-works/pi-ai/models";

export {
  classifierProviderId,
  gatewayCustomBaseUrl,
  gatewayFrontDoor,
  gatewayModelRoute,
  gatewaySettings,
  type GatewayCustomProvider,
} from "./gateway";

export interface BuildProvidersOptions {
  /** Names the app to tiny-ai-gateway, as `X-App-Name` on every call. */
  appName?: string;
  /** Kinds the app adds. One with an `api` is built like a built-in kind; one without is left to the app. */
  kinds?: ExtraKinds;
}

const API_FACTORIES: Record<ChatApi, () => ReturnType<typeof openAICompletionsApi>> = {
  "anthropic-messages": documentAnthropicApi,
  "openai-completions": safeOpenAICompletionsApi,
  "openai-responses": openAIResponsesApi,
  "google-generative-ai": googleGenerativeAIApi,
};

/** The pi provider and model id that serve one of an account's chat models. */
export function chatModelRoute(
  account: Pick<ProviderAccount, "id" | "kind">,
  upstreamId: string,
): { providerId: string; upstreamId: string } {
  return account.kind === "cloudflare-ai-gateway"
    ? gatewayModelRoute(account, upstreamId)
    : { providerId: account.id, upstreamId };
}

function keyAuth(name: string, account: ProviderAccount, credentials: CredentialResolver) {
  return {
    apiKey: {
      name,
      resolve: async ({ signal }: { signal: AbortSignal }) => {
        if (!account.hasCredential) return { auth: { apiKey: "no-key" }, source: "none" };
        const key = await credentials.resolve(account.id, signal);
        return key ? { auth: { apiKey: key }, source: "vault" } : undefined;
      },
    },
  };
}

function withOpenRouterCaching(row: ModelRow, baseUrl: string): ModelRow {
  const claudeOnOpenRouter =
    URL.canParse(baseUrl) &&
    new URL(baseUrl).hostname === "openrouter.ai" &&
    row.upstreamId.startsWith(ANTHROPIC_PREFIX);
  return claudeOnOpenRouter
    ? { ...row, compat: { cacheControlFormat: "anthropic", ...row.compat } }
    : row;
}

/** The pi providers that serve every enabled account's models. */
export function buildProviders(
  config: ModelConfig,
  credentials: CredentialResolver,
  options: BuildProvidersOptions = {},
): Provider[] {
  const byId = new Map(config.providers.map((account) => [account.id, account]));
  const providers: Provider[] = [];
  for (const account of config.providers) {
    if (!account.enabled) continue;
    const rows = config.models.filter((row) => row.providerId === account.id);
    if (account.kind === "cloudflare-ai-gateway") {
      providers.push(...gatewayProviders(account, rows, credentials));
      continue;
    }
    if (account.kind === "tiny-ai-gateway") {
      const provider = tinyAiGatewayProvider(account, rows, credentials, options.appName);
      if (provider) providers.push(provider);
      continue;
    }
    if (account.viaProviderId) {
      const gateway = byId.get(account.viaProviderId);
      if (!gateway?.enabled) continue;
      const route = gatewayRouteProvider(account, gateway, rows, credentials);
      if (route) providers.push(route);
      continue;
    }
    const spec = kindSpec(account.kind, options.kinds);
    const { api } = spec;
    if (!api) continue;
    const baseUrl = trimSlash(account.baseUrl || spec.defaultBaseUrl || "");
    if (!baseUrl) continue;
    providers.push(
      createProvider({
        id: account.id,
        name: account.name,
        baseUrl,
        auth: keyAuth(`${spec.label} key`, account, credentials),
        models: rows
          .filter((row) => row.type === "chat")
          .map((row) => chatModel(withOpenRouterCaching(row, baseUrl), account.id, api, baseUrl)),
        api: API_FACTORIES[api](),
      }) as Provider,
    );
  }
  return providers;
}
