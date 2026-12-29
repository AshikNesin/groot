// Discovery is left out on purpose: it holds the model catalogs of a dozen
// providers. Import it from `@groot/ai/discovery`.
export { AIClient as AI } from "./client";

export * from "./account";
export * from "./capabilities";
export * from "./catalog";
export * from "./client";
export * from "./config";
export * from "./failure";
export * from "./fallback";
export { PROVIDER_KINDS, type ExtraKinds, type KindSpec } from "./kinds";
export * from "./messages";
export type { ModelInput } from "./model-facts";
export {
  sanitizeOpenAICompletionsPayload,
  supportsAssistantReasoningFields,
} from "./openai-compat";
export * from "./prompt";
export {
  buildProviders,
  classifierProviderId,
  createModels,
  gatewayCustomBaseUrl,
  type BuildProvidersOptions,
  type GatewayCustomProvider,
} from "./providers";
export * from "./schema";
export * from "./test-call";
export * from "./types";
