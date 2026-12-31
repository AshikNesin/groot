import type { Api, ClassifierApi, ClassifierModel, Model } from "@earendil-works/pi-ai";
import { ANTHROPIC_MODELS } from "@earendil-works/pi-ai/providers/anthropic.models";
import { CLOUDFLARE_AI_GATEWAY_MODELS } from "@earendil-works/pi-ai/providers/cloudflare-ai-gateway.models";
import { CLOUDFLARE_WORKERS_AI_CLASSIFIER_MODELS } from "@earendil-works/pi-ai/providers/cloudflare-workers-ai.models";
import { DEEPSEEK_MODELS } from "@earendil-works/pi-ai/providers/deepseek.models";
import { FIREWORKS_MODELS } from "@earendil-works/pi-ai/providers/fireworks.models";
import { GOOGLE_MODELS } from "@earendil-works/pi-ai/providers/google.models";
import { GROQ_MODELS } from "@earendil-works/pi-ai/providers/groq.models";
import { MISTRAL_MODELS } from "@earendil-works/pi-ai/providers/mistral.models";
import { OPENAI_MODELS } from "@earendil-works/pi-ai/providers/openai.models";
import { OPENROUTER_MODELS } from "@earendil-works/pi-ai/providers/openrouter.models";
import { TOGETHER_MODELS } from "@earendil-works/pi-ai/providers/together.models";
import { XAI_MODELS } from "@earendil-works/pi-ai/providers/xai.models";
import { ZAI_MODELS } from "@earendil-works/pi-ai/providers/zai.models";
import type { ProviderKind } from "./config";
import { kindSpec, type ExtraKinds } from "./kinds";
import { lastSegment } from "./util";

/**
 * Part of model discovery (`@groot/ai/discovery`), which holds the model
 * catalogs of a dozen providers. Only `discovery.ts` and its siblings import
 * this module, so a request never loads them.
 */

/** The catalogs by provider, and what they say of a model from its name alone. */

export interface DiscoveredModel {
  upstreamId: string;
  name: string;
  type: "chat" | "classifier";
  contextWindow: number;
  maxOutputTokens: number;
  imageInput: boolean;
  reasoning: boolean;
  compat: Record<string, unknown> | null;
  known: boolean;
}

const values = <T>(catalog: unknown) => Object.values(catalog as Record<string, T>);

const CATALOGS_BY_HOST: readonly [string, Model<Api>[]][] = [
  ["api.anthropic.com", values(ANTHROPIC_MODELS)],
  ["api.openai.com", values(OPENAI_MODELS)],
  ["generativelanguage.googleapis.com", values(GOOGLE_MODELS)],
  ["openrouter.ai", values(OPENROUTER_MODELS)],
  ["api.groq.com", values(GROQ_MODELS)],
  ["api.deepseek.com", values(DEEPSEEK_MODELS)],
  ["api.mistral.ai", values(MISTRAL_MODELS)],
  ["api.together.xyz", values(TOGETHER_MODELS)],
  ["api.z.ai", values(ZAI_MODELS)],
  ["api.x.ai", values(XAI_MODELS)],
  ["api.fireworks.ai", values(FIREWORKS_MODELS)],
];

/** Every catalog's models by id; a provider earlier in the list wins. */
const ANYWHERE = new Map<string, Model<Api>>();
for (const model of CATALOGS_BY_HOST.flatMap(([, models]) => models)) {
  if (!ANYWHERE.has(model.id)) ANYWHERE.set(model.id, model);
}

export const GATEWAY_CHAT = values<Model<Api>>(CLOUDFLARE_AI_GATEWAY_MODELS);
export const WORKERS_AI_CLASSIFIERS = values<ClassifierModel<ClassifierApi>>(
  CLOUDFLARE_WORKERS_AI_CLASSIFIER_MODELS,
);

const hostOf = (url: string | null) => {
  try {
    return url ? new URL(url).hostname : "";
  } catch {
    return "";
  }
};

const STRICT_GATEWAY_PREFIXES = new Set([
  "groq",
  "cerebras",
  "openai",
  "mistral",
  "xai",
  "grok",
  "anthropic",
  "google-ai-studio",
]);

function catalogEntry(
  kind: ProviderKind,
  baseUrl: string | null,
  upstreamId: string,
  kinds: ExtraKinds | undefined,
) {
  if (kind === "cloudflare-ai-gateway") {
    const exact = GATEWAY_CHAT.find((m) => m.id === upstreamId);
    if (exact) return exact;
    const entry = ANYWHERE.get(lastSegment(upstreamId));
    if (!entry) return undefined;
    const prefix = upstreamId.includes("/")
      ? upstreamId.slice(0, upstreamId.indexOf("/")).toLowerCase()
      : "";
    return STRICT_GATEWAY_PREFIXES.has(prefix) ? { ...entry, compat: undefined } : entry;
  }
  const host = hostOf(baseUrl ?? kindSpec(kind, kinds).defaultBaseUrl ?? null);
  const own = CATALOGS_BY_HOST.find(([h]) => host === h || host.endsWith(`.${h}`))?.[1];
  const bare = upstreamId.replace(/^models\//, "");
  const ownExact = own?.find((m) => m.id === bare);
  if (ownExact) return ownExact;
  const fallback = ANYWHERE.get(bare);
  if (fallback) return { ...fallback, compat: undefined };
  if (!bare.includes("/")) return undefined;
  const entry = ANYWHERE.get(lastSegment(bare));
  return entry && { ...entry, name: upstreamId, compat: undefined };
}

/** What is known of a model from its name alone, or the kind's defaults. */
export function resolveCapabilities(
  kind: ProviderKind,
  baseUrl: string | null,
  upstreamId: string,
  name?: string,
  kinds?: ExtraKinds,
): DiscoveredModel {
  const entry = catalogEntry(kind, baseUrl, upstreamId, kinds);
  const { defaults } = kindSpec(kind, kinds);
  return {
    upstreamId,
    name: name ?? entry?.name ?? upstreamId,
    type: "chat",
    contextWindow: entry?.contextWindow ?? defaults.contextWindow,
    maxOutputTokens: entry?.maxTokens ?? defaults.maxOutputTokens,
    imageInput: entry ? (entry.input ?? []).includes("image") : false,
    reasoning: entry?.reasoning ?? false,
    compat: (entry?.compat as Record<string, unknown> | undefined) ?? null,
    known: entry !== undefined,
  };
}

export const anthropicCompat = (upstream: string) =>
  values<Model<Api>>(ANTHROPIC_MODELS).find((m) => m.id === lastSegment(upstream))?.compat;
