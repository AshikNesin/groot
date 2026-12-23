import { describe, expect, it } from "vite-plus/test";
import {
  buildProviders,
  createModels,
  testUnsavedModel,
  type BuildProvidersOptions,
  type ModelRow,
  type ProviderAccount,
} from "@groot/ai";
import {
  account,
  anthropicText,
  configOf,
  openAiText,
  recordingFetch,
  row,
  type SentRequest,
} from "./fixtures";

const PDF = "c3ludGhldGljIHBkZg==";
const PNG = "c3ludGhldGljIHBuZw==";

async function send(
  provider: ProviderAccount,
  model: ModelRow,
  options: BuildProvidersOptions & {
    key?: string;
    attachment?: { data: string; mimeType: string };
  },
): Promise<SentRequest | undefined> {
  const models = createModels();
  const credentials = { resolve: async () => options.key };
  for (const built of buildProviders(configOf(provider, model), credentials, options)) {
    models.setProvider(built);
  }
  const { sent, fetch } = recordingFetch(() => new Response("{}", { status: 400 }));
  const { attachment } = options;
  await models.complete(
    models.getModels()[0]!,
    {
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Read this." },
            ...(attachment ? [{ type: "image" as const, ...attachment }] : []),
          ],
          timestamp: 1,
        },
      ],
    },
    { fetch, maxRetries: 0, maxTokens: 64 },
  );
  return sent[0];
}

const tiny = (overrides: Partial<ProviderAccount> = {}) =>
  account({
    id: "aigw",
    kind: "tiny-ai-gateway",
    baseUrl: "https://aigw.example.com",
    ...overrides,
  });

describe("tiny-ai-gateway accounts", () => {
  it.each([
    ["anthropic/claude-sonnet-5-5", "/v1/messages"],
    ["claude-haiku-4-5", "/v1/messages"],
    ["openai/gpt-5", "/v1/chat/completions"],
    ["my-route", "/v1/chat/completions"],
  ])("sends %s as written to %s", async (id, path) => {
    const request = await send(tiny(), row({ id, providerId: "aigw" }), { key: "tgw_test" });
    expect(new URL(request!.url).pathname).toBe(path);
    expect(request!.body.model).toBe(id);
  });

  it.each([
    ["openai/gpt-5.4-mini", "max_completion_tokens"],
    ["reseller/gpt-5.4-mini", "max_completion_tokens"],
    ["reseller/openai/o3", "max_completion_tokens"],
    ["groq/openai/gpt-oss-20b", "max_tokens"],
    ["my-route", "max_tokens"],
  ])("limits the answer of %s with %s", async (id, field) => {
    const request = await send(tiny(), row({ id, providerId: "aigw" }), { key: "tgw_test" });
    const limits = Object.keys(request!.body).filter((name) => name.startsWith("max_"));
    expect(limits).toEqual([field]);
  });

  it("calls an alias marked as Claude on the Messages API, without sending the mark", async () => {
    const alias = row({
      id: "smart",
      providerId: "aigw",
      compat: { api: "anthropic-messages" },
    });
    const request = await send(tiny(), alias, { key: "tgw_test" });
    expect(new URL(request!.url).pathname).toBe("/v1/messages");
    expect(JSON.stringify(request!.body)).not.toContain("anthropic-messages");
  });

  it.each(["https://aigw.example.com/v1", "https://aigw.example.com/v1/messages/"])(
    "accepts %s as its base URL",
    async (baseUrl) => {
      const claude = row({ id: "claude-haiku-4-5", providerId: "aigw" });
      const request = await send(tiny({ baseUrl }), claude, { key: "tgw_test" });
      expect(request!.url).toMatch(/^https:\/\/aigw\.example\.com\/v1\/messages(\?|$)/);
    },
  );

  it.each(["anthropic/claude-haiku-4-5", "openai/gpt-5"])(
    "names the app and sends no auth header for a keyless %s call",
    async (id) => {
      const request = await send(tiny({ hasCredential: false }), row({ id, providerId: "aigw" }), {
        appName: " my-app\n",
      });
      expect(request!.headers.get("x-app-name")).toBe("my-app");
      expect(request!.headers.has("authorization")).toBe(false);
      expect(request!.headers.has("x-api-key")).toBe(false);
    },
  );

  it.each([
    ["anthropic/claude-haiku-4-5", "x-api-key", "tgw_test"],
    ["openai/gpt-5", "authorization", "Bearer tgw_test"],
  ])("sends %s the key and the app name", async (id, header, value) => {
    const request = await send(tiny(), row({ id, providerId: "aigw" }), {
      key: "tgw_test",
      appName: "my-app",
    });
    expect(request!.headers.get(header)).toBe(value);
    expect(request!.headers.get("x-app-name")).toBe("my-app");
  });

  it("does not fall back to a keyless call when the account's key is missing", async () => {
    const claude = row({ id: "claude-haiku-4-5", providerId: "aigw" });
    expect(await send(tiny(), claude, { key: undefined })).toBeUndefined();
  });

  it("names the app only to tiny-ai-gateway", async () => {
    const other = account({ id: "oai", kind: "openai-chat" });
    const request = await send(other, row({ id: "gpt-5", providerId: "oai" }), {
      key: "sk-test",
      appName: "my-app",
    });
    expect(request!.headers.has("x-app-name")).toBe(false);
  });
});

describe("a PDF on its way to Claude", () => {
  const cloudflare = account({
    id: "cf",
    kind: "cloudflare-ai-gateway",
    settings: { accountId: "acc", gatewayId: "gate" },
  });
  const routes: [string, ProviderAccount, string][] = [
    ["Anthropic", account({ id: "a", kind: "anthropic" }), "claude-haiku-4-5"],
    ["tiny-ai-gateway", tiny(), "anthropic/claude-haiku-4-5"],
    ["Cloudflare AI Gateway", cloudflare, "anthropic/claude-haiku-4-5"],
  ];

  it.each(routes)("is a document block in the body %s gets", async (_name, provider, id) => {
    const model = row({ id, providerId: provider.id, imageInput: true });
    const attachment = { data: PDF, mimeType: "application/pdf" };
    const request = await send(provider, model, { key: "k", attachment });
    expect(request!.url).toContain("/v1/messages");
    expect(request!.body.messages[0].content).toEqual([
      { type: "text", text: "Read this." },
      expect.objectContaining({
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: PDF },
      }),
    ]);
  });

  it.each(routes)("leaves an image an image for %s", async (_name, provider, id) => {
    const model = row({ id, providerId: provider.id, imageInput: true });
    const attachment = { data: PNG, mimeType: "image/png" };
    const request = await send(provider, model, { key: "k", attachment });
    expect(request!.body.messages[0].content[1]).toMatchObject({
      type: "image",
      source: { type: "base64", media_type: "image/png", data: PNG },
    });
  });

  it("is a document inside a tool result too", async () => {
    const provider = account({ id: "a", kind: "anthropic" });
    const model = row({ id: "claude-haiku-4-5", providerId: "a", imageInput: true });
    const models = createModels();
    for (const built of buildProviders(configOf(provider, model), {
      resolve: async () => "k",
    })) {
      models.setProvider(built);
    }
    const { sent, fetch } = recordingFetch(() => anthropicText("ok"));
    const call = await models.complete(
      models.getModels()[0]!,
      { messages: [{ role: "user", content: "hi", timestamp: 1 }] },
      { fetch },
    );
    await models.complete(
      models.getModels()[0]!,
      {
        messages: [
          { role: "user", content: "hi", timestamp: 1 },
          { ...call, content: [{ type: "toolCall", id: "t1", name: "open", arguments: {} }] },
          {
            role: "toolResult",
            toolCallId: "t1",
            toolName: "open",
            content: [{ type: "image", data: PDF, mimeType: "application/pdf" }],
            isError: false,
            timestamp: 2,
          },
        ],
      },
      { fetch },
    );
    const body = JSON.stringify(sent[1]!.body);
    expect(body).toContain('"type":"document"');
    expect(body).not.toContain('"type":"image"');
  });
});

describe("testUnsavedModel", () => {
  it("says what the provider answered", async () => {
    const provider = tiny();
    const config = configOf(provider, row({ id: "openai/gpt-5", providerId: "aigw" }));
    const credentials = { resolve: async () => "tgw_test" };
    const { sent, fetch } = recordingFetch(() => openAiText("OK"));
    const options = { fetch, appName: "my-app" };
    expect(
      await testUnsavedModel(config, credentials, "aigw", "openai/gpt-5", options),
    ).toMatchObject({ ok: true });
    expect(sent[0]!.headers.get("x-app-name")).toBe("my-app");
    expect(
      await testUnsavedModel(config, credentials, "aigw", "openai/absent", options),
    ).toMatchObject({ ok: false, error: "The model isn't set up." });
  });
});
