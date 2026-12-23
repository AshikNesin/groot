import type { ThinkingLevel } from "@earendil-works/pi-ai";

export type {
  Api,
  AssistantMessage,
  AssistantMessageEvent,
  AssistantMessageEventStream,
  Context,
  ImageContent,
  KnownProvider,
  Message,
  Model,
  SimpleStreamOptions,
  StopReason,
  StreamOptions as PiAIStreamOptions,
  TextContent,
  ThinkingContent,
  Tool as PiAITool,
  ToolCall,
  ToolResultMessage,
  Usage,
  UserMessage,
} from "@earendil-works/pi-ai";

export type { ThinkingLevel };

/** A provider in a pi-ai registry, as `buildProviders` returns it. */
export type { Models, Provider as ModelProvider } from "@earendil-works/pi-ai/models";

// Re-export the schema builders pi-ai tool definitions accept (pi-ai 1.5
// dropped its TypeBox compat re-exports; Tool.parameters now takes pi-schema
// builders, TypeBox schemas, or any JSON Schema object).
export type { Schema, Static } from "@earendil-works/pi-schema";

/**
 * Options for `ai.complete()` and `ai.stream()`
 */
export interface CompletionOptions {
  /** System prompt */
  systemPrompt?: string;
  /** Temperature (0-2, lower = more deterministic) */
  temperature?: number;
  /** Max tokens in response */
  maxTokens?: number;
  /** Abort signal for cancellation */
  signal?: AbortSignal;
  /** Reasoning level for thinking models */
  reasoning?: ThinkingLevel;
}

/**
 * Options for `ai.generateObject()`
 */
export interface GenerateObjectOptions extends CompletionOptions {
  /** Name of the tool the model answers through (defaults to "extract_data"); other characters than letters, digits, `_` and `-` become `_` */
  schemaName?: string;
  /** Description for the schema shown to the LLM */
  schemaDescription?: string;
}
