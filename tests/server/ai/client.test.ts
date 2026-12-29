import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import {
  AI,
  definePrompt,
  gatewayAccount,
  providerAccount,
  type AccountClientConfig,
  type Message,
  type PiAITool,
  type ThinkingLevel,
} from "@groot/ai";
import {
  createFauxAI,
  fauxAssistantMessage,
  fauxText,
  fauxThinking,
  fauxToolCall,
} from "@groot/ai/testing";
import {
  anthropicText,
  anthropicToolCall,
  openAiText,
  openAiToolCall,
  recordingFetch,
} from "./fixtures";

const ROOT = "https://aigw.example.com";
const gateway = gatewayAccount({ TINY_AIGW_BASE_URL: ROOT, TINY_AIGW_API_KEY: "tgw_test" });
const cloudflare = gatewayAccount({
  CLOUDFLARE_API_KEY: "cf_test",
  CLOUDFLARE_ACCOUNT_ID: "acc",
  CLOUDFLARE_GATEWAY_ID: "gate",
});

// Network-free tests: every case fails fast before any provider call.
describe("AIClient", () => {
  const ai = new AI({ account: gateway, model: "a" });

  it("refuses an account that cannot serve the model, naming both", () => {
    const account = providerAccount({ kind: "cloudflare-ai-gateway", name: "Edge" });
    expect(() => new AI({ account, model: "gpt-5" })).toThrow(/"Edge".*cannot serve "gpt-5"/);
  });

  it("withModel returns a client bound to the new model id", () => {
    expect(ai.withModel("b").model.id).toBe("b");
  });

  it("generateObject rejects non-object schemas before calling the provider", async () => {
    await expect(ai.generateObject({ prompt: "x", schema: z.string() })).rejects.toThrow(
      /ZodObject/,
    );
  });

  it("execute validates input before calling the provider", async () => {
    const prompt = definePrompt({
      name: "test",
      inputSchema: z.object({ q: z.string() }),
      outputSchema: z.object({ answer: z.string() }),
      getMessages: (input) => [{ role: "user", content: input.q }],
    });
    // @ts-expect-error intentionally invalid input
    await expect(ai.execute(prompt, { q: 42 })).rejects.toThrow();
  });
});

describe("gatewayAccount", () => {
  it("picks tiny-ai-gateway when its URL is set, with or without a key", () => {
    const both = { TINY_AIGW_BASE_URL: ROOT, CLOUDFLARE_API_KEY: "x" };
    expect(gatewayAccount(both)).toMatchObject({
      kind: "tiny-ai-gateway",
      baseUrl: ROOT,
      hasCredential: false,
    });
    expect(gateway.hasCredential).toBe(true);
  });

  it("names the variables when no gateway is complete", () => {
    expect(() => gatewayAccount({ CLOUDFLARE_API_KEY: "secret-value" })).toThrow(
      /TINY_AIGW_BASE_URL.*CLOUDFLARE_ACCOUNT_ID/,
    );
  });

  it("asks for the key on each request and keeps it out of the account", async () => {
    const env = { TINY_AIGW_BASE_URL: ROOT, TINY_AIGW_API_KEY: "first" };
    const account = gatewayAccount(env);
    const { sent, fetch } = recordingFetch(() => openAiText("ok"));
    vi.stubGlobal("fetch", fetch);
    const ai = new AI({ account, model: "openai/gpt-5" });
    await ai.complete("hi");
    env.TINY_AIGW_API_KEY = "second";
    await ai.complete("hi");
    vi.unstubAllGlobals();

    expect(sent.map((r) => r.headers.get("authorization"))).toEqual([
      "Bearer first",
      "Bearer second",
    ]);
    expect(JSON.stringify(account)).not.toMatch(/first|second/);
  });
});

/** What goes over the wire, and what comes back, on each API. */
describe("AIClient over HTTP", () => {
  const person = z.object({ name: z.string(), age: z.number() });
  const jane = { name: "Jane", age: 28 };
  const pdf = { type: "file" as const, mimeType: "application/pdf", data: "c3ludGhldGlj" };

  afterEach(() => vi.unstubAllGlobals());

  function clientOn(
    config: Pick<AccountClientConfig, "account" | "model"> & Partial<AccountClientConfig>,
    ...answers: (() => Response)[]
  ) {
    const { sent, fetch } = recordingFetch(...answers);
    vi.stubGlobal("fetch", fetch);
    return { ai: new AI(config), sent };
  }

  it.each([
    ["tiny-ai-gateway", gateway, `${ROOT}/v1/messages`],
    [
      "Cloudflare",
      cloudflare,
      "https://gateway.ai.cloudflare.com/v1/acc/gate/anthropic/v1/messages",
    ],
  ])("extracts from a PDF on Claude through %s", async (_name, account, url) => {
    const { ai, sent } = clientOn(
      { account, model: "anthropic/claude-haiku-5-5", appName: "my-app" },
      () => anthropicToolCall("read_card", jane),
    );
    const result = await ai.generateObject({
      messages: [{ role: "user", content: [{ type: "text", text: "Read it." }, pdf] }],
      schema: person,
      schemaName: "read card",
    });

    expect(result).toEqual(jane);
    expect(sent[0]!.url.split("?")[0]).toBe(url);
    const { body } = sent[0]!;
    expect(body.messages[0].content[1]).toMatchObject({
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: pdf.data },
    });
    expect(body.tools[0].name).toBe("read_card");
    expect(body.tool_choice).toEqual({ type: "tool", name: "read_card" });
    expect(body.thinking).toEqual({ type: "disabled" });
  });

  it.each([
    ["always thinks", "anthropic/claude-sonnet-5-5"],
    ["is not in the catalog", "anthropic/claude-unheard-of"],
  ])("lets Claude choose the tool on a model that %s", async (_why, model) => {
    const { ai, sent } = clientOn({ account: gateway, model }, () =>
      anthropicToolCall("extract_data", jane),
    );
    expect(await ai.generateObject({ prompt: "x", schema: person })).toEqual(jane);
    expect(sent[0]!.body.tool_choice?.type ?? "auto").toBe("auto");
    expect(sent[0]!.body.thinking?.type).not.toBe("disabled");
    expect(JSON.stringify(sent[0]!.body.system)).toContain('\\"extract_data\\" tool');
  });

  it("does not force the tool while the model reasons", async () => {
    const { ai, sent } = clientOn({ account: gateway, model: "claude-haiku-5-5" }, () =>
      anthropicToolCall("extract_data", jane),
    );
    await ai.generateObject({ prompt: "x", schema: person, reasoning: "high" });
    expect(sent[0]!.body.tool_choice?.type ?? "auto").toBe("auto");
    expect(sent[0]!.body.thinking.type).toBe("adaptive");
  });

  it("forces the tool on chat completions, except on models that refuse it", async () => {
    const { ai, sent } = clientOn({ account: gateway, model: "openai/gpt-5" }, () =>
      openAiToolCall("extract_data", jane),
    );
    await ai.generateObject({ prompt: "x", schema: person });
    await ai.withModel("deepseek/deepseek-v4-pro").generateObject({ prompt: "x", schema: person });
    expect(sent[0]!.body.tool_choice).toEqual({
      type: "function",
      function: { name: "extract_data" },
    });
    expect(sent[1]!.body.tool_choice ?? "auto").toBe("auto");
  });

  it("reads JSON the model wrote as text", async () => {
    const { ai } = clientOn({ account: gateway, model: "claude-haiku-5-5" }, () =>
      anthropicText(`Here it is:\n\`\`\`json\n${JSON.stringify(jane)}\n\`\`\``),
    );
    expect(await ai.generateObject({ prompt: "x", schema: person })).toEqual(jane);
  });

  it("refuses a file the model cannot read before sending anything", async () => {
    const { ai, sent } = clientOn({ account: gateway, model: "z-ai/glm-5.2" }, () =>
      openAiText("ok"),
    );
    const ask = (model: string, file: { mimeType: string; data: string }) =>
      ai.withModel(model).complete({ prompt: [{ type: "image", ...file }] });
    const image = { mimeType: "image/png", data: "cG5n" };

    await expect(ask("z-ai/glm-5.2", image)).rejects.toThrow(/does not accept image/);
    await expect(ask("z-ai/glm-5.2", pdf)).rejects.toThrow(/does not accept a native document/);
    await expect(ask("my-route", pdf)).rejects.toThrow(/does not accept a native document/);
    await expect(ask("claude-haiku-5-5", { mimeType: "text/csv", data: "YSxi" })).rejects.toThrow(
      /PDF documents only/,
    );
    const read = async () => {
      for await (const _ of ai.stream({ prompt: [{ type: "image", ...image }] }));
    };
    await expect(read()).rejects.toThrow(/does not accept image/);
    expect(sent).toHaveLength(0);
  });

  it("refuses a PDF for a GPT model, and for Claude over chat completions, before sending", async () => {
    const { ai, sent } = clientOn({ account: gateway, model: "openai/gpt-5" }, () =>
      openAiToolCall("extract_data", jane),
    );
    const read = (client: AI) =>
      client.generateObject({ messages: [{ role: "user", content: [pdf] }], schema: person });
    await expect(read(ai)).rejects.toThrow(
      'Model "openai/gpt-5" does not accept a native document (application/pdf): convert it to page images or text',
    );

    const openAiStyle = providerAccount({
      kind: "openai-chat",
      baseUrl: "https://llm.example.com/v1",
    });
    const claude = new AI({ account: openAiStyle, model: "anthropic/claude-haiku-5-5" });
    await expect(read(claude)).rejects.toThrow(/Chat Completions carries images only/);
    expect(sent).toHaveLength(0);
  });

  it("sends a PDF over chat completions to Gemini, or where the app says it is read", async () => {
    const rules = [
      { test: /^doc-gpt$/, capabilities: { nativeDocuments: true, nativeImages: true } },
    ];
    const { ai, sent } = clientOn(
      { account: gateway, model: "gemini/gemini-2.5-flash", capabilityRules: rules },
      () => openAiText("ok"),
    );
    const prompt = [{ type: "image" as const, mimeType: pdf.mimeType, data: pdf.data }];
    await ai.complete({ prompt });
    await ai.withModel("doc-gpt").complete({ prompt });
    const url = `data:application/pdf;base64,${pdf.data}`;
    expect(sent.map((request) => request.body.messages[0].content[0].image_url.url)).toEqual([
      url,
      url,
    ]);
  });

  it("takes the app's word for a model the catalog does not know", async () => {
    const { ai, sent } = clientOn(
      {
        account: gateway,
        model: { upstreamId: "my-route", compat: { api: "anthropic-messages" } },
      },
      () => anthropicText("ok"),
    );
    await ai.complete({ prompt: [{ type: "image", mimeType: pdf.mimeType, data: pdf.data }] });
    expect(sent[0]!.url).toContain(`${ROOT}/v1/messages`);
    expect(sent[0]!.body.model).toBe("my-route");
    expect(sent[0]!.body.messages[0].content[0].type).toBe("document");
  });
});

/**
 * Behaviour against scripted responses: pi-ai's faux provider answers through
 * the same complete/stream path a real provider takes. Model ids pick the
 * effort rules in packages/ai/src/capabilities.ts.
 */
describe("AIClient against a faux provider", () => {
  let faux: ReturnType<typeof createFauxAI>;
  /**
   * What the client sent, per call. Providers get a transcript: the system
   * prompt and tools ride on a leading system message.
   */
  let sent: Array<{
    model: string;
    systemPrompt?: string;
    tools: PiAITool[];
    messages: Message[];
    reasoning?: ThinkingLevel;
  }>;

  const person = z.object({ name: z.string(), age: z.number() });

  /** Script responses, recording what each call sent. */
  function respond(...messages: ReturnType<typeof fauxAssistantMessage>[]) {
    faux.setResponses(
      messages.map((message) => (transcript, options, _state, model) => {
        const [first, ...rest] = transcript.messages;
        const system = first?.role === "system" ? first : undefined;
        sent.push({
          model: model.id,
          systemPrompt: typeof system?.content === "string" ? system.content : undefined,
          tools: system?.toolsAdded ?? [],
          messages: (system ? rest : transcript.messages) as Message[],
          reasoning: options?.reasoning,
        });
        return message;
      }),
    );
  }

  const client = (id = "faux-1") => faux.ai.withModel(id);

  beforeEach(() => {
    sent = [];
    faux = createFauxAI({
      models: [
        { id: "faux-1", reasoning: true },
        { id: "cline-pass/kimi-k3", reasoning: true },
        { id: "cline-pass/glm-5.2", reasoning: true },
        { id: "cline-pass/kimi-k2.6", reasoning: true },
      ],
    });
  });

  it("takes a ready registry and model, and finds the others on it", () => {
    const ai = client();
    expect(ai.model).toBe(faux.getModel("faux-1"));
    expect(ai.withModel("cline-pass/glm-5.2").model).toMatchObject({
      id: "cline-pass/glm-5.2",
      api: faux.api,
      provider: "faux",
    });
    expect(() => ai.withModel("absent")).toThrow(/Unknown model "absent"/);
  });

  describe("complete", () => {
    it("joins the text blocks and leaves out thinking", async () => {
      respond(fauxAssistantMessage([fauxThinking("hmm"), fauxText("Bon"), fauxText("jour")]));
      expect(await client().complete({ prompt: "hello", systemPrompt: "Translate." })).toBe(
        "Bonjour",
      );
      expect(sent[0].systemPrompt).toBe("Translate.");
      expect(sent[0].messages).toMatchObject([{ role: "user", content: "hello" }]);
    });

    it("throws the provider's message when the response stopped on an error", async () => {
      respond(fauxAssistantMessage([], { stopReason: "error", errorMessage: "quota exceeded" }));
      await expect(client().complete("hi")).rejects.toThrow("quota exceeded");
    });

    it("names the stop reason when an aborted response carries no message", async () => {
      respond(fauxAssistantMessage([], { stopReason: "aborted" }));
      await expect(client().complete("hi")).rejects.toThrow("AI request aborted");
    });
  });

  describe("generateObject", () => {
    it("returns the tool call's arguments, validated, and offers the schema as the only tool", async () => {
      respond(
        fauxAssistantMessage([
          fauxText("Calling the tool."),
          fauxToolCall("extract_person", { name: "Jane", age: 28 }),
        ]),
      );
      const result = await client().generateObject({
        prompt: "Jane is 28.",
        schema: person,
        schemaName: "extract_person",
        schemaDescription: "A person",
      });
      expect(result).toEqual({ name: "Jane", age: 28 });
      expect(sent[0].tools.map((tool) => [tool.name, tool.description])).toEqual([
        ["extract_person", "A person"],
      ]);
      expect(sent[0].systemPrompt).toContain('"extract_person" tool');
    });

    it("takes the first tool call when there are several", async () => {
      respond(
        fauxAssistantMessage([
          fauxToolCall("extract_data", { name: "First", age: 1 }),
          fauxToolCall("extract_data", { name: "Second", age: 2 }),
        ]),
      );
      expect(await client().generateObject({ prompt: "x", schema: person })).toEqual({
        name: "First",
        age: 1,
      });
    });

    it("throws when the model answers in text instead of calling the tool", async () => {
      respond(fauxAssistantMessage("Jane is 28."));
      await expect(client().generateObject({ prompt: "x", schema: person })).rejects.toThrow(
        /did not return a tool call/,
      );
    });

    it("takes the asked-for tool over another the model called first", async () => {
      respond(
        fauxAssistantMessage([
          fauxToolCall("other", { name: "Wrong", age: 0 }),
          fauxToolCall("extract_data", { name: "Right", age: 1 }),
        ]),
      );
      expect(await client().generateObject({ prompt: "x", schema: person })).toEqual({
        name: "Right",
        age: 1,
      });
    });

    it.each([
      ["bare", '{"name":"Jane","age":28}'],
      ["wrapped in prose", 'Sure: {"name":"Jane","age":28} as asked.'],
      ["with braces and fences in a string", '{"name":"```\\n}{\\n```","age":28}'],
    ])("accepts %s JSON text in place of a tool call", async (_how, text) => {
      respond(fauxAssistantMessage(text));
      expect(await client().generateObject({ prompt: "x", schema: person })).toMatchObject({
        age: 28,
      });
    });

    it("validates JSON text like a tool call, and says when it was cut off", async () => {
      respond(
        fauxAssistantMessage('{"name":"Jane"}'),
        fauxAssistantMessage('{"name":"Ja', { stopReason: "length" }),
      );
      const ask = () => client().generateObject({ prompt: "x", schema: person });
      await expect(ask()).rejects.toThrow(/text output failed schema validation/);
      await expect(ask()).rejects.toThrow(/cut off at maxTokens/);
    });

    it("keeps the parse error as the cause when the text is not JSON", async () => {
      respond(fauxAssistantMessage("no JSON here"));
      await expect(client().generateObject({ prompt: "x", schema: person })).rejects.toMatchObject({
        message: expect.stringContaining("its text is not JSON"),
        cause: expect.any(SyntaxError),
      });
    });

    it("throws when the tool call's arguments fail the schema", async () => {
      respond(fauxAssistantMessage(fauxToolCall("extract_data", { name: "Jane", age: "old" })));
      await expect(client().generateObject({ prompt: "x", schema: person })).rejects.toThrow(
        /failed schema validation/,
      );
    });

    it("throws the provider's message on an error stop before looking for a tool call", async () => {
      respond(
        fauxAssistantMessage(fauxToolCall("extract_data", { name: "Jane", age: 28 }), {
          stopReason: "error",
          errorMessage: "context window exceeded",
        }),
      );
      await expect(client().generateObject({ prompt: "x", schema: person })).rejects.toThrow(
        "context window exceeded",
      );
    });
  });

  describe("stream", () => {
    it("yields the text as it arrives", async () => {
      const text = "The quick brown fox jumps over the lazy dog, twice over.";
      respond(fauxAssistantMessage([fauxThinking("plan"), fauxText(text)]));
      const chunks: string[] = [];
      for await (const chunk of client().stream("tell me")) chunks.push(chunk);
      expect(chunks.length).toBeGreaterThan(1);
      expect(chunks.join("")).toBe(text);
    });

    it("throws the provider's message when the stream ends on an error", async () => {
      respond(fauxAssistantMessage([], { stopReason: "error", errorMessage: "upstream 502" }));
      const read = async () => {
        for await (const _ of client().stream("tell me"));
      };
      await expect(read()).rejects.toThrow("upstream 502");
    });

    it("throws when the provider has nothing to answer with", async () => {
      faux.setResponses([]);
      const read = async () => {
        for await (const _ of client().stream("tell me"));
      };
      await expect(read()).rejects.toThrow("No more faux responses queued");
    });
  });

  describe("execute", () => {
    const extractPerson = definePrompt({
      name: "extract-person",
      description: "Extract a person",
      inputSchema: z.object({ text: z.string() }),
      outputSchema: person,
      reasoning: "high",
      getMessages: (input) => [
        { role: "system", content: "Extract person data." },
        { role: "user", content: input.text },
      ],
    });

    it("sends the prompt's messages and tool, and returns the validated output", async () => {
      respond(fauxAssistantMessage(fauxToolCall("extract-person", { name: "Jane", age: 28 })));
      expect(await client().execute(extractPerson, { text: "Jane is 28." })).toEqual({
        name: "Jane",
        age: 28,
      });
      expect(sent[0].tools.map((tool) => tool.name)).toEqual(["extract-person"]);
      expect(sent[0].messages).toMatchObject([{ role: "user" }]);
      expect(sent[0].reasoning).toBe("high");
    });

    it("runs on another model of the same provider when asked", async () => {
      respond(fauxAssistantMessage(fauxToolCall("extract-person", { name: "Jane", age: 28 })));
      await client().execute(
        extractPerson,
        { text: "Jane is 28." },
        { model: "cline-pass/glm-5.2" },
      );
      expect(sent[0].model).toBe("cline-pass/glm-5.2");
    });
  });

  describe("reasoning", () => {
    const sentReasoning = async (model: string, reasoning?: ThinkingLevel) => {
      respond(fauxAssistantMessage("ok"));
      await client(model).complete({ prompt: "think", reasoning });
      return sent.at(-1)?.reasoning;
    };

    it("sends none when none is asked for", async () => {
      expect(await sentReasoning("cline-pass/kimi-k3")).toBeUndefined();
    });

    it("sends a level the model accepts as asked", async () => {
      expect(await sentReasoning("cline-pass/kimi-k3", "max")).toBe("max");
      expect(await sentReasoning("faux-1", "medium")).toBe("medium");
    });

    it("caps a level above the model's highest effort", async () => {
      expect(await sentReasoning("cline-pass/glm-5.2", "max")).toBe("xhigh");
      expect(await sentReasoning("faux-1", "xhigh")).toBe("high");
    });

    it("leaves the parameter out for a model without effort control", async () => {
      expect(await sentReasoning("cline-pass/kimi-k2.6", "high")).toBeUndefined();
    });

    it("applies the same cap when streaming", async () => {
      respond(fauxAssistantMessage("ok"));
      for await (const _ of client("cline-pass/glm-5.2").stream({ prompt: "x", reasoning: "max" }));
      expect(sent[0].reasoning).toBe("xhigh");
    });

    it("leaves the level to pi-ai for a model whose levels it knows", async () => {
      const { models } = faux.ai.raw();
      const model = { ...faux.getModel("faux-1")!, thinkingLevelMap: { xhigh: "xhigh" } };
      respond(fauxAssistantMessage("ok"));
      await new AI({ models, model }).complete({ prompt: "x", reasoning: "xhigh" });
      expect(sent[0].reasoning).toBe("xhigh");
    });
  });
});

/** The faux provider sits before pi-ai's own clamp, so these read the request itself. */
describe("the reasoning effort on the wire", () => {
  const efforts: unknown[] = [];

  beforeEach(() => {
    efforts.length = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        efforts.push(JSON.parse(String(init?.body)).reasoning_effort);
        return openAiText("ok");
      }),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  const client = (upstreamId: string) =>
    new AI({
      account: providerAccount({
        kind: "openai-chat",
        baseUrl: "https://llm.example.com/v1",
        apiKey: () => "key",
      }),
      model: { upstreamId, reasoning: true },
    });

  it.each([
    ["kimi-k3", "max", "max"],
    ["cline-pass/glm-5.2", "xhigh", "xhigh"],
    ["cline-pass/glm-5.2", "max", "xhigh"],
    ["glm-5.2", "max", "high"],
    ["kimi-k3", "medium", "low"],
    ["some-brand-new-model", "max", "high"],
  ] as const)("asks %s for %s as %s", async (model, reasoning, expected) => {
    await client(model).complete({ prompt: "x", reasoning });
    for await (const _ of client(model).stream({ prompt: "x", reasoning }));
    expect(efforts).toEqual([expected, expected]);
  });
});

/**
 * `embed()` goes through the OpenAI SDK, so these stand at the network: they
 * record every request the SDK makes and answer it, then assert where the
 * account's key was sent.
 */
describe("AIClient.embed", () => {
  let requests: Array<{
    url: string;
    model: string;
    authorization: string | null;
    cfAuth: string | null;
    appName: string | null;
  }>;

  beforeEach(() => {
    requests = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        const body = JSON.parse(String(init?.body)) as { model: string; input: string[] };
        requests.push({
          url: String(input),
          model: body.model,
          authorization: headers.get("authorization"),
          cfAuth: headers.get("cf-aig-authorization"),
          appName: headers.get("x-app-name"),
        });
        return new Response(
          JSON.stringify({
            object: "list",
            data: body.input.map((_, index) => ({
              object: "embedding",
              index,
              embedding: [0.1, 0.2],
            })),
            model: "x",
            usage: { prompt_tokens: 1, total_tokens: 1 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it("sends the key to the account's endpoint, not to OpenAI", async () => {
    const account = providerAccount({
      kind: "openai-chat",
      baseUrl: "https://llm.example.com/v1",
      apiKey: () => "gateway-secret",
    });
    const vectors = await new AI({ account, model: "m" }).embed(["a", "b"]);

    expect(vectors).toEqual([
      [0.1, 0.2],
      [0.1, 0.2],
    ]);
    expect(requests).toEqual([
      {
        url: "https://llm.example.com/v1/embeddings",
        model: "text-embedding-3-small",
        authorization: "Bearer gateway-secret",
        cfAuth: null,
        appName: null,
      },
    ]);
  });

  it.each(["anthropic/claude-haiku-5-5", "openai/gpt-5"])(
    "asks tiny-ai-gateway beside %s, naming the app and sending no stand-in key",
    async (model) => {
      const account = gatewayAccount({ TINY_AIGW_BASE_URL: `${ROOT}/v1` });
      await new AI({ account, model, appName: "my-app" }).embed("a");
      expect(requests).toEqual([
        {
          url: `${ROOT}/v1/embeddings`,
          model: "openai/text-embedding-3-small",
          authorization: null,
          cfAuth: null,
          appName: "my-app",
        },
      ]);
    },
  );

  it("asks OpenAI through Cloudflare on the gateway's token alone", async () => {
    const ai = new AI({
      account: cloudflare,
      model: "anthropic/claude-haiku-5-5",
      embeddingModel: "openai/text-embedding-3-large",
    });
    await ai.embed("a");
    expect(requests).toEqual([
      {
        url: "https://gateway.ai.cloudflare.com/v1/acc/gate/openai/embeddings",
        model: "text-embedding-3-large",
        authorization: null,
        cfAuth: "Bearer cf_test",
        appName: null,
      },
    ]);
  });

  it("refuses an account without an embeddings endpoint, sending nothing", async () => {
    const account = providerAccount({ kind: "anthropic", apiKey: () => "sk-test" });
    const ai = new AI({ account, model: "claude-haiku-5-5" });
    await expect(ai.embed("a")).rejects.toThrow(/OpenAI-compatible endpoint/);
    expect(requests).toEqual([]);
  });
});
