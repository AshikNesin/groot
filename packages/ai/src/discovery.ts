import type { Api, Model } from "@earendil-works/pi-ai";
import {
  GATEWAY_CHAT,
  WORKERS_AI_CLASSIFIERS,
  resolveCapabilities,
  type DiscoveredModel,
} from "./discovery-catalog";
import {
  DiscoveryError,
  MAX_MODELS,
  listAnthropic,
  listGemini,
  listedTinyAiGatewayModel,
  openAiList,
  openAiModel,
  type DiscoverInput,
} from "./discovery-listers";
import { kindSpec } from "./kinds";
import { appNameHeaders, isTinyAiGatewayList, tinyAiGatewayRoot } from "./tiny-ai-gateway";
import { trimSlash } from "./util";

/**
 * Model discovery and endpoint detection. This module holds the model catalogs
 * of a dozen providers, so it has its own import path (`@groot/ai/discovery`)
 * and must never be imported by another module of this package.
 */

export { resolveCapabilities, type DiscoveredModel } from "./discovery-catalog";
export { DiscoveryError, type DiscoverInput, type DiscoveryGet } from "./discovery-listers";
export { PROVIDER_TEMPLATES, type ProviderTemplate } from "./provider-templates";

function gatewayModel(baseUrl: string | null, model: Model<Api>): DiscoveredModel {
  const resolved = resolveCapabilities("cloudflare-ai-gateway", baseUrl, model.id);
  return model.id.startsWith("workers-ai/")
    ? { ...resolved, name: `${resolved.name} (Workers AI)` }
    : resolved;
}

export async function discoverModels(input: DiscoverInput): Promise<DiscoveredModel[]> {
  const { kind, kinds } = input;
  if (kind === "faux") return [];
  if (kind === "cloudflare-ai-gateway") {
    return [
      ...GATEWAY_CHAT.map((m) => gatewayModel(input.baseUrl, m)),
      ...WORKERS_AI_CLASSIFIERS.map((m) => ({
        upstreamId: m.id,
        name: m.name,
        type: "classifier" as const,
        contextWindow: m.contextWindow,
        maxOutputTokens: 0,
        imageInput: false,
        reasoning: false,
        compat: null,
        known: true,
      })),
    ];
  }
  const spec = kindSpec(kind, kinds);
  const base = trimSlash(input.baseUrl ?? spec.defaultBaseUrl ?? "");
  if (!base) throw new DiscoveryError("invalid", "The account has no endpoint.");
  if (kind === "tiny-ai-gateway") {
    const auth: Record<string, string> = input.apiKey
      ? { Authorization: `Bearer ${input.apiKey}` }
      : {};
    const headers = { ...(input.headers ?? auth), ...appNameHeaders(input.appName) };
    const list = await openAiList({ ...input, headers }, `${tinyAiGatewayRoot(base)}/v1`);
    return list.flatMap(listedTinyAiGatewayModel);
  }
  if (spec.api === "anthropic-messages") {
    return (await listAnthropic(input, base))
      .slice(0, MAX_MODELS)
      .map((m) => resolveCapabilities(kind, base, m.id, m.name, kinds));
  }
  if (spec.api === "google-generative-ai") {
    return (await listGemini(input, base)).slice(0, MAX_MODELS).map((m) => {
      const resolved = resolveCapabilities(kind, base, m.id, m.name, kinds);
      return {
        ...resolved,
        ...(m.context ? { contextWindow: m.context } : {}),
        ...(m.output ? { maxOutputTokens: m.output } : {}),
      };
    });
  }
  return (await openAiList(input, base)).flatMap((item) => openAiModel(input, base, item));
}

export interface DetectedEndpoint {
  kind: "openai-chat" | "anthropic" | "tiny-ai-gateway";
  baseUrl: string;
  models: DiscoveredModel[];
}

const rank: Record<DiscoveryError["code"], number> = {
  key_rejected: 0,
  invalid: 1,
  unreachable: 2,
};

/**
 * Find out what answers at a URL: tiny-ai-gateway, or any server with an
 * OpenAI- or Anthropic-style model list. A gateway that lists no models yet
 * cannot be told apart and is reported as `openai-chat`.
 */
export async function detectEndpoint(
  input: Omit<DiscoverInput, "kind" | "headers" | "kinds"> & { baseUrl: string },
): Promise<DetectedEndpoint> {
  const base = trimSlash(input.baseUrl);
  const versioned = /\/v\d+[a-z]*$/i.test(base);
  const attempts: { kind: "openai-chat" | "anthropic"; baseUrl: string }[] = [
    { kind: "openai-chat", baseUrl: base },
    ...(versioned ? [] : [{ kind: "openai-chat" as const, baseUrl: `${base}/v1` }]),
    { kind: "anthropic", baseUrl: base.replace(/\/v1$/i, "") },
  ];
  let refused: DiscoveryError | undefined;
  for (const attempt of attempts) {
    try {
      if (attempt.kind === "anthropic") {
        return { ...attempt, models: await discoverModels({ ...input, ...attempt }) };
      }
      const list = await openAiList({ ...input, ...attempt }, attempt.baseUrl);
      return isTinyAiGatewayList(list)
        ? {
            kind: "tiny-ai-gateway",
            baseUrl: tinyAiGatewayRoot(attempt.baseUrl),
            models: list.flatMap(listedTinyAiGatewayModel),
          }
        : {
            ...attempt,
            models: list.flatMap((item) => openAiModel(attempt, attempt.baseUrl, item)),
          };
    } catch (error) {
      if (!(error instanceof DiscoveryError)) throw error;
      if (!refused || rank[error.code] < rank[refused.code]) refused = error;
    }
  }
  throw new DiscoveryError(
    refused?.code ?? "unreachable",
    `Couldn't find an OpenAI- or Anthropic-compatible model list at ${base}. ${refused?.message ?? ""}`.trim(),
  );
}
