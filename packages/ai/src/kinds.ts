import type { BuiltinProviderKind, ProviderKind } from "./config";

export type ChatApi =
  | "anthropic-messages"
  | "openai-completions"
  | "openai-responses"
  | "google-generative-ai";

export interface KindSpec {
  label: string;
  /** The API the kind's models speak. A kind without one builds no provider here. */
  api?: ChatApi;
  defaultBaseUrl?: string;
  /** Limits for a model nothing is known about. */
  defaults: { contextWindow: number; maxOutputTokens: number };
}

/** Kinds an app adds to the built-in ones, by name. */
export type ExtraKinds = Readonly<Record<string, KindSpec>>;

export const CLOUDFLARE_GATEWAY_HOST = "https://gateway.ai.cloudflare.com";

const OPENAI_DEFAULTS = { contextWindow: 128_000, maxOutputTokens: 16_384 };

export const PROVIDER_KINDS: Readonly<Record<BuiltinProviderKind, KindSpec>> = {
  anthropic: {
    label: "Anthropic",
    api: "anthropic-messages",
    defaultBaseUrl: "https://api.anthropic.com",
    defaults: { contextWindow: 200_000, maxOutputTokens: 32_000 },
  },
  "openai-chat": {
    label: "OpenAI Chat",
    api: "openai-completions",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaults: OPENAI_DEFAULTS,
  },
  "openai-responses": {
    label: "OpenAI Responses",
    api: "openai-responses",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaults: OPENAI_DEFAULTS,
  },
  gemini: {
    label: "Gemini",
    api: "google-generative-ai",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaults: { contextWindow: 1_000_000, maxOutputTokens: 65_536 },
  },
  "cloudflare-ai-gateway": {
    label: "Cloudflare AI Gateway",
    defaultBaseUrl: CLOUDFLARE_GATEWAY_HOST,
    defaults: OPENAI_DEFAULTS,
  },
  "tiny-ai-gateway": {
    label: "tiny-ai-gateway",
    defaults: OPENAI_DEFAULTS,
  },
  faux: {
    label: "Faux (tests)",
    defaults: OPENAI_DEFAULTS,
  },
};

/** A kind's spec, the built-in ones first; an unknown kind has no API. */
export function kindSpec(kind: ProviderKind, extra: ExtraKinds = {}): KindSpec {
  if (Object.hasOwn(PROVIDER_KINDS, kind)) return PROVIDER_KINDS[kind as BuiltinProviderKind];
  if (Object.hasOwn(extra, kind)) return extra[kind]!;
  return { label: kind, defaults: OPENAI_DEFAULTS };
}
