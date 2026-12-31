import type { ProviderKind } from "./config";

/** The providers the "add a provider" form offers, each with the endpoint it starts from. */

export interface ProviderTemplate {
  id: string;
  label: string;
  kind: ProviderKind;
  baseUrl: string | null;
  aggregator?: boolean;
  keyless?: boolean;
  privateNetwork?: boolean;
}

export const PROVIDER_TEMPLATES: readonly ProviderTemplate[] = [
  { id: "anthropic", label: "Anthropic", kind: "anthropic", baseUrl: "https://api.anthropic.com" },
  { id: "openai", label: "OpenAI", kind: "openai-responses", baseUrl: "https://api.openai.com/v1" },
  {
    id: "gemini",
    label: "Gemini",
    kind: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    kind: "openai-chat",
    baseUrl: "https://openrouter.ai/api/v1",
    aggregator: true,
  },
  {
    id: "cloudflare-ai-gateway",
    label: "Cloudflare AI Gateway",
    kind: "cloudflare-ai-gateway",
    baseUrl: null,
    aggregator: true,
  },
  { id: "groq", label: "Groq", kind: "openai-chat", baseUrl: "https://api.groq.com/openai/v1" },
  { id: "deepseek", label: "DeepSeek", kind: "openai-chat", baseUrl: "https://api.deepseek.com" },
  { id: "mistral", label: "Mistral", kind: "openai-chat", baseUrl: "https://api.mistral.ai/v1" },
  {
    id: "together",
    label: "Together",
    kind: "openai-chat",
    baseUrl: "https://api.together.xyz/v1",
    aggregator: true,
  },
  { id: "zai", label: "z.ai", kind: "openai-chat", baseUrl: "https://api.z.ai/api/paas/v4" },
  {
    id: "zai-coding",
    label: "z.ai Coding Plan",
    kind: "openai-chat",
    baseUrl: "https://api.z.ai/api/coding/paas/v4",
  },
  {
    id: "tiny-ai-gateway",
    label: "tiny-ai-gateway",
    kind: "tiny-ai-gateway",
    baseUrl: "http://localhost:8080",
    aggregator: true,
    keyless: true,
    privateNetwork: true,
  },
  {
    id: "ollama",
    label: "Ollama",
    kind: "openai-chat",
    baseUrl: "http://localhost:11434/v1",
    keyless: true,
    privateNetwork: true,
  },
];
