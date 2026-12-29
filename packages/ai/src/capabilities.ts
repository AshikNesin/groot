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
  // gpt-oss is text-only even under the openai/ prefix
  { test: /gpt-oss/i, capabilities: NONE },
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

/**
 * Highest `reasoning_effort` a model accepts, or undefined when the model
 * exposes no effort control (always-on or toggle-only thinking) and the
 * parameter must be omitted entirely.
 *
 * Sourced from ClinePass's model catalog — the `reasoningOptions` effort
 * values embedded in the cline CLI (v3.0.52):
 *   kimi-k3                          → ["low", "high", "max"]
 *   deepseek-v4-flash/pro, glm-5.2,
 *   qwen3.8-max                      → up to "xhigh"
 *   kimi-k2.6/k2.7-code, qwen3.7*,
 *   mimo*, minimax-m3                → [] (no effort control)
 *
 * Unknown models default to "high" — the highest value every mainstream
 * OpenAI-compatible reasoning API accepts.
 */
const EFFORT_RULES: Array<{ test: RegExp; max: ReasoningEffort | null }> = [
  // Must precede the kimi-k2 rule (both match the "kimi" family).
  { test: /kimi-k3/i, max: "max" },
  { test: /deepseek-v4|glm-5\.2|qwen3\.8/i, max: "xhigh" },
  { test: /kimi-k2|qwen3\.7|mimo|minimax/i, max: null },
];

export function maxReasoningEffort(modelId: string): ReasoningEffort | undefined {
  for (const rule of EFFORT_RULES) {
    if (rule.test.test(modelId)) {
      return rule.max ?? undefined;
    }
  }
  return "high";
}

const EFFORT_ORDER: readonly ReasoningEffort[] = [
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

/**
 * The reasoning level to send to `modelId` for a requested one: the request
 * capped at `maxReasoningEffort(modelId)`, or undefined when the model takes
 * no effort control and the parameter must be left out.
 */
export function clampReasoningEffort(
  modelId: string,
  requested: ReasoningEffort,
): ReasoningEffort | undefined {
  const max = maxReasoningEffort(modelId);
  if (max === undefined) return undefined;
  return EFFORT_ORDER.indexOf(requested) > EFFORT_ORDER.indexOf(max) ? max : requested;
}
