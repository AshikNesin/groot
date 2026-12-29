import type { Api, Model } from "@earendil-works/pi-ai";
import { createModels, type Models } from "@earendil-works/pi-ai/models";
import { validateToolCall } from "@earendil-works/pi-ai/utils/validation";
import type { z } from "zod";
import type { ClientAccount } from "./account";
import { assertReadableAttachments } from "./attachments";
import { clampReasoningEffort, type CapabilityRule } from "./capabilities";
import type { CredentialResolver } from "./config";
import { embedTexts } from "./embeddings";
import type { ExtraKinds } from "./kinds";
import { toPiContext, type PromptMessage } from "./messages";
import { catalogEntry, modelRow, type ModelInput } from "./model-facts";
import type { PromptDefinition } from "./prompt";
import { buildProviders, chatModelRoute } from "./providers";
import { zodToSchema } from "./schema";
import { forcedToolOptions, readStructuredOutput, toolNameFor } from "./structured-output";
import type {
  AssistantMessage,
  CompletionOptions,
  Context,
  GenerateObjectOptions,
  ImageContent,
  PiAITool,
  TextContent,
  ThinkingLevel,
} from "./types";

interface CommonConfig {
  /** Model used by `embed()`. Defaults to OpenAI's `text-embedding-3-small`. */
  embeddingModel?: string;
  /** Checked before the built-in rules on which files a model reads. */
  capabilityRules?: CapabilityRule[];
}

/** One provider account and a model on it, by its name there. */
export interface AccountClientConfig extends CommonConfig {
  account: ClientAccount;
  /** The model's name, or that with facts the built-in catalog lacks. */
  model: string | ModelInput;
  /** Names the app to tiny-ai-gateway. */
  appName?: string;
  /** Provider kinds the app adds. */
  kinds?: ExtraKinds;
}

/** A ready registry and one of its models, such as a model catalog's `piModel(id)`. */
export interface RegistryClientConfig extends CommonConfig {
  models: Models;
  model: Model<Api>;
}

export type AIConfig = AccountClientConfig | RegistryClientConfig;

export type CompleteParams = CompletionOptions & {
  prompt: string | (TextContent | ImageContent)[];
};

export type StreamParams = CompleteParams;

export type GenerateObjectParams<T> = GenerateObjectOptions & {
  schema: z.ZodType<T>;
} & (
    | { prompt: string | (TextContent | ImageContent)[]; messages?: never }
    | { messages: PromptMessage[]; prompt?: never }
  );

const NO_CREDENTIALS: CredentialResolver = { resolve: async () => undefined };

/** Build the account's provider with this one model on it. */
function connect(config: AccountClientConfig): { models: Models; model: Model<Api> } {
  const { account, appName, kinds } = config;
  const input = typeof config.model === "string" ? { upstreamId: config.model } : config.model;
  const row = modelRow(account, input, { kinds, rules: config.capabilityRules });
  const models = createModels();
  const providers = buildProviders(
    { providers: [account], models: [row], roles: {} },
    account.credentials ?? NO_CREDENTIALS,
    { appName, kinds },
  );
  for (const provider of providers) models.setProvider(provider);
  const route = chatModelRoute(account, row.upstreamId);
  const model = models.getModel(route.providerId, route.upstreamId);
  if (!model) {
    throw new Error(
      `Provider account "${account.name}" (${account.kind}) cannot serve "${row.upstreamId}". ` +
        "Check that it is enabled and that its base URL or gateway settings are filled in.",
    );
  }
  const known = catalogEntry(row.upstreamId);
  return {
    models,
    model: known ? { ...model, cost: known.cost, thinkingLevelMap: known.thinkingLevelMap } : model,
  };
}

/**
 * A simple client for one model: text, streaming, structured output, typed
 * prompts and embeddings, on the package's provider layer.
 */
export class AIClient {
  private readonly config: AIConfig;
  private readonly models: Models;
  /** The underlying pi-ai model. */
  readonly model: Model<Api>;

  constructor(config: AIConfig) {
    this.config = config;
    const { models, model } = "account" in config ? connect(config) : config;
    this.models = models;
    this.model = model;
  }

  /** A new client for another model on the same account. */
  withModel(modelId: string): AIClient {
    const { config } = this;
    if ("account" in config) return new AIClient({ ...config, model: modelId });
    const model = config.models.getModel(config.model.provider, modelId);
    if (!model) throw new Error(`Unknown model "${modelId}" on "${config.model.provider}".`);
    return new AIClient({ ...config, model });
  }

  /** Simple text completion: send a prompt, get a string back. */
  async complete(params: string | CompleteParams): Promise<string> {
    const { prompt, ...options } = typeof params === "string" ? { prompt: params } : params;
    const context = toPiContext([{ role: "user", content: prompt }], options.systemPrompt);
    const response = await this.runComplete(context, options);
    return response.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("");
  }

  /** Stream a text completion as text deltas. */
  async *stream(params: string | StreamParams): AsyncGenerator<string, void, undefined> {
    const { prompt, ...options } = typeof params === "string" ? { prompt: params } : params;
    const context = toPiContext([{ role: "user", content: prompt }], options.systemPrompt);
    assertReadableAttachments(this.model, context, this.config.capabilityRules);
    const streamOptions = this.streamOptions(options);
    const reasoning = this.reasoningFor(options);
    const events = reasoning
      ? this.models.streamSimple(this.modelAt(reasoning), context, { ...streamOptions, reasoning })
      : this.models.stream(this.model, context, streamOptions);

    for await (const event of events) {
      if (event.type === "text_delta") {
        yield event.delta;
      } else if (event.type === "error") {
        throw new Error(event.error.errorMessage || "AI streaming error");
      }
    }
  }

  /**
   * Generate an object that matches a Zod schema. The model is asked to call a
   * tool with that shape, and made to where it allows it; one that writes the
   * JSON as text instead is read the same way.
   */
  async generateObject<T>(params: GenerateObjectParams<T>): Promise<T> {
    const { prompt, messages, schema, ...options } = params;

    // Tool parameters must be objects: reject anything else up front.
    // Zod 3 uses `_def.typeName` ("ZodObject"); Zod 4 uses `_def.type` ("object").
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const def = (schema as any)._def;
    const typeName: string | undefined = def?.type ?? def?.typeName;
    if (typeName !== "ZodObject" && typeName !== "object") {
      throw new Error(
        "generateObject requires a ZodObject schema. Tool parameters must be objects, " +
          `received: ${typeName || "unknown"}`,
      );
    }
    if (messages === undefined && prompt === undefined) {
      throw new Error("generateObject requires either `prompt` or `messages`.");
    }

    const toolName = toolNameFor(options.schemaName);
    const tool: PiAITool = {
      name: toolName,
      description: options.schemaDescription || "Extract structured data from the provided input",
      parameters: zodToSchema(schema),
    };
    const systemPrompt = [
      options.systemPrompt ?? "You are a data extraction assistant.",
      `Always use the "${toolName}" tool to return your response. Never respond with plain text.`,
    ].join("\n\n");
    const context = toPiContext(messages ?? [{ role: "user", content: prompt! }], systemPrompt);
    context.tools = [tool];

    const known = catalogEntry(this.model.id) !== undefined;
    const response = await this.runComplete(
      context,
      options,
      forcedToolOptions(this.model, toolName, known),
    );
    return readStructuredOutput(response, toolName, schema);
  }

  /**
   * Run a prompt definition: validates the input, builds the messages and
   * returns Zod-validated output. Pass `options.model` to run the same prompt
   * on another model of the same account.
   */
  async execute<Input, Output>(
    prompt: PromptDefinition<Input, Output>,
    input: Input,
    options?: { model?: string; signal?: AbortSignal },
  ): Promise<Output> {
    const parsed = prompt.inputSchema.parse(input);
    const client = options?.model ? this.withModel(options.model) : this;
    return client.generateObject<Output>({
      messages: prompt.getMessages(parsed),
      schema: prompt.outputSchema,
      schemaName: prompt.name,
      schemaDescription: prompt.description,
      reasoning: prompt.reasoning,
      maxTokens: prompt.maxTokens,
      temperature: prompt.temperature,
      signal: options?.signal,
    });
  }

  /**
   * Embed texts through the account's OpenAI-compatible embeddings endpoint,
   * with the credential its other calls use.
   */
  async embed(texts: string | string[]): Promise<number[][]> {
    return embedTexts(
      this.models,
      this.model,
      "account" in this.config ? this.config.account : undefined,
      Array.isArray(texts) ? texts : [texts],
      { model: this.config.embeddingModel },
    );
  }

  /** Escape hatch: the pi-ai registry and model, for full control. */
  raw() {
    return { models: this.models, model: this.model, validateToolCall };
  }

  /** `direct` holds options for the model's own API, sent only when no reasoning is asked for. */
  private async runComplete(
    context: Context,
    options: CompletionOptions,
    direct: Record<string, unknown> = {},
  ): Promise<AssistantMessage> {
    assertReadableAttachments(this.model, context, this.config.capabilityRules);
    const streamOptions = this.streamOptions(options);
    const reasoning = this.reasoningFor(options);
    const response = reasoning
      ? await this.models.completeSimple(this.modelAt(reasoning), context, {
          ...streamOptions,
          reasoning,
        })
      : await this.models.complete(this.model, context, { ...streamOptions, ...direct });
    if (response.stopReason === "error" || response.stopReason === "aborted") {
      throw new Error(response.errorMessage || `AI request ${response.stopReason}`);
    }
    return response;
  }

  /**
   * The reasoning level to send. pi-ai clamps it for a model it knows the
   * levels of (one with a `thinkingLevelMap`). Any other model gets the request
   * capped at `maxReasoningEffort(model.id)`, and none at all when it takes no
   * effort control.
   */
  private reasoningFor(options: CompletionOptions): ThinkingLevel | undefined {
    if (!options.reasoning || this.model.thinkingLevelMap) return options.reasoning;
    return clampReasoningEffort(this.model.id, options.reasoning);
  }

  /**
   * The model to pass along with a level from `reasoningFor`. pi-ai lowers
   * "xhigh" and "max" to "high" unless the model's own map names them.
   */
  private modelAt(reasoning: ThinkingLevel): Model<Api> {
    return this.model.thinkingLevelMap
      ? this.model
      : { ...this.model, thinkingLevelMap: { [reasoning]: reasoning } };
  }

  private streamOptions({ temperature, maxTokens, signal }: CompletionOptions) {
    return {
      ...(temperature !== undefined && { temperature }),
      ...(maxTokens !== undefined && { maxTokens }),
      ...(signal && { signal }),
    };
  }
}
