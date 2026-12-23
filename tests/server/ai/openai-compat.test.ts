import { describe, expect, it } from "vite-plus/test";
import {
  buildProviders,
  createModels,
  sanitizeOpenAICompletionsPayload,
  supportsAssistantReasoningFields,
  type AssistantMessage,
  type Message,
  type ModelConfig,
  type ModelRow,
} from "@groot/ai";
import { account, configOf, openAiText, openAiToolCall, recordingFetch, row } from "./fixtures";

const credentials = { resolve: async () => "test-key" };

const jsonError = (error: unknown) =>
  new Response(JSON.stringify(error), {
    status: 400,
    headers: { "content-type": "application/json" },
  });

const undeclaredTool = () =>
  jsonError({
    error: {
      message:
        "Tool call validation failed: attempted to call tool 'web_search' which was not in request.tools",
      type: "invalid_request_error",
      code: "tool_use_failed",
    },
  });

const groq = account({
  id: "groq-acct",
  kind: "openai-chat",
  baseUrl: "https://api.groq.com/openai/v1",
});

function registry(config: ModelConfig, fetch: typeof globalThis.fetch) {
  const models = createModels();
  for (const provider of buildProviders(config, credentials)) models.setProvider(provider);
  return (model: ModelRow, messages: Message[], tools: string[] = []): Promise<AssistantMessage> =>
    models.completeSimple(
      models.getModel(model.providerId, model.upstreamId)!,
      {
        messages,
        tools: tools.map((name) => ({
          name,
          description: name,
          parameters: { type: "object", properties: {} },
        })),
      },
      { fetch, maxRetries: 0 },
    );
}

const user = (content: string): Message => ({ role: "user", content, timestamp: 1 });

const assistants = (body: { messages: Record<string, unknown>[] }) =>
  body.messages.filter((m) => m.role === "assistant");

const REASONING_FIELDS = ["reasoning_content", "reasoning", "reasoning_text"];

describe("OpenAI-completions compatibility recovery", () => {
  it("tells the model which tools it has after a strict provider refuses an undeclared one", async () => {
    const llama = row({ id: "llama-3.3-70b-versatile", providerId: groq.id });
    const { sent, fetch } = recordingFetch(undeclaredTool, () => openAiToolCall("web_fetch", {}));
    const reply = await registry(configOf(groq, llama), fetch)(
      llama,
      [user("search the web")],
      ["web_fetch"],
    );

    expect(reply.stopReason).toBe("toolUse");
    expect(sent).toHaveLength(2);
    const retried = JSON.stringify(sent[1]!.body.messages.at(-1));
    expect(retried).toContain("search the web");
    expect(retried).toContain("not in the available tool list (web_fetch)");
  });

  it("stops retrying after the bounded limit when a provider keeps refusing", async () => {
    const llama = row({ id: "llama-3.3-70b-versatile", providerId: groq.id });
    const { sent, fetch } = recordingFetch(undeclaredTool);
    const reply = await registry(configOf(groq, llama), fetch)(llama, [user("search the web")]);

    expect(sent).toHaveLength(3);
    expect(reply.stopReason).toBe("error");
    expect(reply.errorMessage).toContain("attempted to call tool 'web_search'");
  });

  it("replays reasoning_content to DeepSeek and never to Groq, whichever model produced it", async () => {
    const deepseek = account({
      id: "ds-acct",
      kind: "openai-chat",
      baseUrl: "https://api.deepseek.com",
    });
    const reasoner = row({
      id: "deepseek-reasoner",
      providerId: deepseek.id,
      reasoning: true,
      compat: { requiresReasoningContentOnAssistantMessages: true, thinkingFormat: "deepseek" },
    });
    const oss = row({
      id: "openai/gpt-oss-120b",
      providerId: groq.id,
      reasoning: true,
      compat: { requiresReasoningContentOnAssistantMessages: true },
    });
    const { sent, fetch } = recordingFetch(() => openAiText("reply", "thinking"));
    const ask = registry(
      { providers: [deepseek, groq], models: [reasoner, oss], roles: {} },
      fetch,
    );
    const thread: Message[] = [];
    for (const model of [reasoner, reasoner, oss, oss]) {
      thread.push(user("next"));
      thread.push(await ask(model, thread));
    }

    expect(assistants(sent[1]!.body)[0]!.reasoning_content).toBe("thinking");
    for (const [index, replayed] of [
      [2, 2],
      [3, 3],
    ] as const) {
      const messages = assistants(sent[index]!.body);
      expect(messages).toHaveLength(replayed);
      for (const message of messages) {
        for (const field of REASONING_FIELDS) expect(message).not.toHaveProperty(field);
      }
    }
  });

  it("retries once without reasoning_content when an unknown proxy refuses it", async () => {
    const proxy = account({
      id: "proxy",
      kind: "openai-chat",
      baseUrl: "https://llm.custom-proxy.example/v1",
    });
    const model = row({
      id: "custom-reasoning",
      providerId: proxy.id,
      reasoning: true,
      compat: { requiresReasoningContentOnAssistantMessages: true },
    });
    const { sent, fetch } = recordingFetch(
      () => openAiText("hello", "plan"),
      () =>
        jsonError({
          code: "bad_request",
          message:
            "messages.4' : for 'role:assistant' the following must be satisfied[('messages.4' : property 'reasoning_content' is unsupported)]",
          type: "invalid_request_error",
        }),
      () => openAiText("recovered"),
    );
    const ask = registry(configOf(proxy, model), fetch);
    const first = await ask(model, [user("hi")]);
    const reply = await ask(model, [user("hi"), first, user("continue")]);

    expect(reply.stopReason).toBe("stop");
    expect(sent).toHaveLength(3);
    expect(assistants(sent[1]!.body)[0]!.reasoning_content).toBe("plan");
    expect(assistants(sent[2]!.body)[0]).not.toHaveProperty("reasoning_content");
  });

  it("identifies strict gateway and non-reasoning targets in supportsAssistantReasoningFields", () => {
    const baseModel = {
      api: "openai-completions" as const,
      name: "M",
      input: ["text" as const],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 128_000,
      maxTokens: 16_384,
    };

    const cfGroq = {
      ...baseModel,
      id: "groq/openai/gpt-oss-120b",
      provider: "gw-1",
      baseUrl: "https://gateway.ai.cloudflare.com/v1/acc/gate/compat",
      reasoning: true,
    };
    expect(supportsAssistantReasoningFields(cfGroq)).toBe(false);

    const payload = {
      model: cfGroq.id,
      messages: [
        { role: "user", content: "hi" },
        { role: "assistant", content: "ok", reasoning_content: "secret", reasoning: "secret" },
      ],
    };
    const sanitized = sanitizeOpenAICompletionsPayload(cfGroq, payload) as {
      messages: Record<string, unknown>[];
    };
    expect(sanitized.messages[1]).toEqual({ role: "assistant", content: "ok" });

    const nonReasoningDeepSeek = {
      ...baseModel,
      id: "deepseek-chat",
      provider: "ds-1",
      baseUrl: "https://api.deepseek.com",
      reasoning: false,
    };
    expect(supportsAssistantReasoningFields(nonReasoningDeepSeek)).toBe(false);
  });
});
