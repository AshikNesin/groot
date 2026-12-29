/**
 * Model capability detection for gateway-hosted models.
 *
 * Different providers behind a gateway accept different attachment types.
 * Gemini and Claude accept native document (PDF) parts; others (e.g. Kimi
 * behind ClinePass) accept images only, so PDFs must be rasterized first. GPT
 * models are among those: OpenAI reads a PDF only as a `file` part, and pi-ai
 * sends every attachment as an image, which OpenAI answers with a 400.
 *
 * Pure and dependency-free so it can be unit-tested without network calls.
 */

export interface ModelCapabilities {
  /** Accepts native document (PDF) attachments. */
  nativeDocuments: boolean;
  /** Accepts image attachments. */
  nativeImages: boolean;
}

export interface CapabilityRule {
  test: RegExp;
  capabilities: ModelCapabilities;
}

const ALL_TRUE: ModelCapabilities = { nativeDocuments: true, nativeImages: true };
const IMAGES_ONLY: ModelCapabilities = { nativeDocuments: false, nativeImages: true };
const NONE: ModelCapabilities = { nativeDocuments: false, nativeImages: false };

/** First match wins; rules are tested case-insensitively against the model id. */
const DEFAULT_RULES: CapabilityRule[] = [
  // Document + image capable providers
  // Gemini only: Vertex also hosts the text-only open models matched below.
  { test: /gemini/i, capabilities: ALL_TRUE },
  { test: /claude|anthropic/i, capabilities: ALL_TRUE },
  // Text only even under the openai/ prefix
  { test: /gpt-oss|gpt-audio|gpt-3\.5|gpt-4(?![\w.-])|o3-mini/i, capabilities: NONE },
  { test: /gpt-4o|gpt-4\.1|gpt-5|openai\//i, capabilities: IMAGES_ONLY },
  // The members of the families below that read images, by version: each family
  // began as text only. Providers write 4.1 as `4.1`, `4-1` or `4p1`.
  { test: /deepseek-(?:v4[.p-]1(?!\d)|flash|[\w.-]*vision)/i, capabilities: IMAGES_ONLY },
  { test: /glm-(?:5[.p-]3-)?flash|glm-[\w.]*v\b/i, capabilities: IMAGES_ONLY },
  // Fireworks alone serves MiniMax M3 without images.
  { test: /fireworks[\w/.-]*minimax-m3$/i, capabilities: NONE },
  { test: /minimax-m3|mimo-v2[.p-](?:5(?!-pro)|6)/i, capabilities: IMAGES_ONLY },
  // Qwen 3.7 Max and the open 3.8 2.4T are text only among the newer ones.
  {
    test: /qwen[\w.-]*-vl|qwen-max-latest|qwen-?(?:3[.p](?:[56]|7(?!-max)|8(?!-2[.p]4t))|4)/i,
    capabilities: IMAGES_ONLY,
  },
  // The rest of them are text only (must precede the cline-pass catch-all below,
  // since cline-pass also serves these: cline-pass/deepseek-v4-pro, etc.)
  { test: /glm|deepseek|qwen|minimax|mimo/i, capabilities: NONE },
  // Kimi reads images since K2.5
  { test: /kimi-k2(?![.p]\d)/i, capabilities: NONE },
  // ClinePass-curated models that remain (e.g. kimi): image-capable, no documents
  { test: /cline-pass|clinepass|kimi/i, capabilities: IMAGES_ONLY },
];

/** What the first matching rule says of a model id, or undefined when none matches. */
export function matchCapabilityRule(
  modelId: string,
  extraRules: CapabilityRule[] = [],
): ModelCapabilities | undefined {
  return [...extraRules, ...DEFAULT_RULES].find((rule) => rule.test.test(modelId))?.capabilities;
}

/**
 * Look up what attachment types a model accepts, based on its model id.
 *
 * Unknown models default to image-only, the shape every OpenAI-compatible
 * endpoint accepts. `extraRules` are checked before the defaults.
 */
export function getModelCapabilities(
  modelId: string,
  extraRules: CapabilityRule[] = [],
): ModelCapabilities {
  return matchCapabilityRule(modelId, extraRules) ?? IMAGES_ONLY;
}

/**
 * Reasoning-effort values accepted by `reasoning_effort` on OpenAI-compatible
 * endpoints (pi-ai's ThinkingLevel plus "max", which ClinePass models use).
 */
export type ReasoningEffort = "minimal" | "low" | "medium" | "high" | "xhigh" | "max";

const EFFORT_ORDER: readonly ReasoningEffort[] = [
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

const effortsUpTo = (max: ReasoningEffort) => EFFORT_ORDER.slice(0, EFFORT_ORDER.indexOf(max) + 1);

/**
 * The `reasoning_effort` values a model accepts, lowest first. None means that
 * it exposes no effort control (always-on or toggle-only thinking) and the
 * parameter must be omitted entirely.
 *
 * Sourced from ClinePass's model catalog — the `reasoningOptions` effort
 * values embedded in the cline CLI (v3.0.52):
 *   kimi-k3                          → ["low", "high", "max"]
 *   deepseek-v4-flash/pro, glm-5.2,
 *   qwen3.8-max                      → up to "xhigh"
 *   kimi-k2.6/k2.7-code, qwen3.7*,
 *   mimo*, minimax-m3                → [] (no effort control)
 * and, for the models after those, from pi-ai's catalogs:
 *   deepseek-v4.1, glm-5.3           → ["low", "high", "max"]
 *   qwen4                            → up to "xhigh"
 *   minimax-m3.1                     → ["low", …, "max"]
 * A level above "high" is listed only where every host in those catalogs takes
 * it. They split on deepseek-v4 and glm-5.2 (xhigh, max or neither) and on
 * qwen3.8-27b, so outside ClinePass these stop at "high" like an unknown model.
 */
const EFFORT_RULES: Array<{ test: RegExp; efforts: readonly ReasoningEffort[] }> = [
  // The newer version first: the rules after these match its family.
  {
    test: /kimi-k3|deepseek-(?:v4[.p-]1(?!\d)|flash)|glm-(?:5[.p-]3|flash)/i,
    efforts: ["low", "high", "max"],
  },
  { test: /minimax-m3[.p]1/i, efforts: ["low", "medium", "high", "xhigh", "max"] },
  {
    test: /cline-pass\/(?:deepseek-v4|glm-5[.p-]2)|qwen-?(?:3[.p]8(?!-27b)|4)/i,
    efforts: effortsUpTo("xhigh"),
  },
  { test: /kimi-k2|qwen3[.p]7|mimo|minimax/i, efforts: [] },
];

/** Unknown models: the values every mainstream OpenAI-compatible reasoning API accepts. */
const DEFAULT_EFFORTS = effortsUpTo("high");

const effortsOf = (modelId: string) =>
  EFFORT_RULES.find((rule) => rule.test.test(modelId))?.efforts ?? DEFAULT_EFFORTS;

/**
 * Highest `reasoning_effort` a model accepts, or undefined when it has no
 * effort control. "high" for a model nothing is known about.
 */
export function maxReasoningEffort(modelId: string): ReasoningEffort | undefined {
  return effortsOf(modelId).at(-1);
}

/**
 * The reasoning level to send to `modelId` for a requested one: the highest it
 * accepts up to the request, or its lowest when all are above. Undefined when
 * the model takes no effort control and the parameter must be left out.
 */
export function clampReasoningEffort(
  modelId: string,
  requested: ReasoningEffort,
): ReasoningEffort | undefined {
  const efforts = effortsOf(modelId);
  const limit = EFFORT_ORDER.indexOf(requested);
  return efforts.findLast((effort) => EFFORT_ORDER.indexOf(effort) <= limit) ?? efforts[0];
}
