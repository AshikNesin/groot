/**
 * Providers whose API refuses a field it does not know. A request to one
 * carries no replayed reasoning, and a model reached through one keeps none of
 * the compat flags another provider's catalog lists for it.
 */
export const STRICT_PROVIDER_SLUGS: ReadonlySet<string> = new Set([
  "groq",
  "cerebras",
  "openai",
  "mistral",
  "xai",
  "grok",
  "anthropic",
  "google-ai-studio",
]);
