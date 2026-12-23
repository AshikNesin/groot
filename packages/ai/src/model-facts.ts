import type { Api, Model } from "@earendil-works/pi-ai";
import { ANTHROPIC_MODELS } from "@earendil-works/pi-ai/providers/anthropic.models";
import { CLOUDFLARE_AI_GATEWAY_MODELS } from "@earendil-works/pi-ai/providers/cloudflare-ai-gateway.models";
import { GOOGLE_MODELS } from "@earendil-works/pi-ai/providers/google.models";
import { OPENAI_MODELS } from "@earendil-works/pi-ai/providers/openai.models";
import { getModelCapabilities, type CapabilityRule } from "./capabilities";
import type { ModelRow, ProviderAccount } from "./config";
import { kindSpec, type ExtraKinds } from "./kinds";
import { tinyAiGatewayApi } from "./tiny-ai-gateway";
import { lastSegment } from "./util";

/** A model by its name at the provider, with whatever the app knows better than the catalog. */
export type ModelInput = Pick<ModelRow, "upstreamId"> &
  Partial<
    Pick<
      ModelRow,
      "name" | "contextWindow" | "maxOutputTokens" | "imageInput" | "reasoning" | "compat"
    >
  >;

const byId = (catalog: object) =>
  new Map((Object.values(catalog) as Model<Api>[]).map((model) => [model.id, model]));

const ANTHROPIC = byId(ANTHROPIC_MODELS);
const OPENAI = byId(OPENAI_MODELS);
const GOOGLE = byId(GOOGLE_MODELS);
const CLOUDFLARE = byId(CLOUDFLARE_AI_GATEWAY_MODELS);

/**
 * pi-ai's catalog entry for a model, by name. Anthropic's own list comes first:
 * it says which Claude models cannot turn thinking off, and Cloudflare's does not.
 */
export function catalogEntry(upstreamId: string): Model<Api> | undefined {
  const bare = lastSegment(upstreamId);
  return ANTHROPIC.get(bare) ?? CLOUDFLARE.get(upstreamId) ?? OPENAI.get(bare) ?? GOOGLE.get(bare);
}

/** Kinds whose catalog compat flags describe the endpoint the account itself calls. */
const OWN_COMPAT: Partial<Record<string, ReadonlyMap<string, Model<Api>>>> = {
  anthropic: ANTHROPIC,
  "openai-responses": OPENAI,
  gemini: GOOGLE,
};

/** Fill in a model row for a client that has only a model's name. */
export function modelRow(
  account: Pick<ProviderAccount, "id" | "kind" | "baseUrl">,
  input: ModelInput,
  options: { kinds?: ExtraKinds; rules?: CapabilityRule[] } = {},
): ModelRow {
  const { upstreamId } = input;
  const entry = catalogEntry(upstreamId);
  const claude = entry?.api === "anthropic-messages" || isClaudeRoute(account, input);
  const { defaults } = kindSpec(claude ? "anthropic" : account.kind, options.kinds);
  const own = account.baseUrl ? undefined : OWN_COMPAT[account.kind]?.get(upstreamId);
  return {
    id: upstreamId,
    providerId: account.id,
    upstreamId,
    name: input.name ?? entry?.name ?? upstreamId,
    type: "chat",
    enabled: true,
    contextWindow: input.contextWindow ?? entry?.contextWindow ?? defaults.contextWindow,
    maxOutputTokens: input.maxOutputTokens ?? entry?.maxTokens ?? defaults.maxOutputTokens,
    imageInput:
      input.imageInput ??
      options.rules?.find((rule) => rule.test.test(upstreamId))?.capabilities.nativeImages ??
      entry?.input.includes("image") ??
      getModelCapabilities(upstreamId, options.rules).nativeImages,
    reasoning: input.reasoning ?? entry?.reasoning ?? claude,
    compat: input.compat ?? (own?.compat as Record<string, unknown> | undefined) ?? null,
    missing: false,
  };
}

function isClaudeRoute(account: Pick<ProviderAccount, "kind">, input: ModelInput): boolean {
  if (account.kind === "anthropic") return true;
  const gateway = account.kind === "tiny-ai-gateway" || account.kind === "cloudflare-ai-gateway";
  return gateway && tinyAiGatewayApi(input.upstreamId, input.compat) === "anthropic-messages";
}
