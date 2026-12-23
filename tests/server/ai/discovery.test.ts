import { describe, expect, it } from "vite-plus/test";
import {
  detectEndpoint,
  discoverModels,
  DiscoveryError,
  resolveCapabilities,
  type DiscoveryGet,
} from "@groot/ai/discovery";

const KEY = "sk-gateway-test";

function network(routes: Record<string, (headers: Record<string, string>) => unknown>) {
  const asked: string[] = [];
  const get: DiscoveryGet = async (url, headers) => {
    asked.push(url);
    const route = routes[url];
    if (!route) return { status: 404, body: "{}" };
    const answer = route(headers);
    return typeof answer === "number"
      ? { status: answer, body: "{}" }
      : { status: 200, body: JSON.stringify(answer) };
  };
  return { get, asked };
}

const bearer = (body: unknown) => (headers: Record<string, string>) =>
  headers.Authorization === `Bearer ${KEY}` ? body : 401;

describe("discovering a custom gateway's models", () => {
  it("reads each model's limits, image input and reasoning from the gateway's list", async () => {
    const { get } = network({
      "https://llm.example.com/v1/models": bearer({
        data: [
          {
            id: "acme/frontier-1",
            name: "Acme Frontier 1",
            context_length: 300_000,
            top_provider: { max_completion_tokens: 20_000 },
            architecture: { input_modalities: ["text", "image"] },
            supported_parameters: ["tools", "reasoning"],
          },
          { id: "acme/small", context_window: 32_000, max_output_tokens: 4_096 },
        ],
      }),
    });
    const models = await discoverModels({
      kind: "openai-chat",
      baseUrl: "https://llm.example.com/v1",
      apiKey: KEY,
      get,
    });
    expect(models).toEqual([
      expect.objectContaining({
        upstreamId: "acme/frontier-1",
        name: "Acme Frontier 1",
        contextWindow: 300_000,
        maxOutputTokens: 20_000,
        imageInput: true,
        reasoning: true,
      }),
      expect.objectContaining({
        upstreamId: "acme/small",
        contextWindow: 32_000,
        maxOutputTokens: 4_096,
        imageInput: false,
        reasoning: false,
      }),
    ]);
  });

  it("knows a catalog model behind a gateway's own prefix", async () => {
    const { get } = network({
      "https://llm.example.com/v1/models": bearer({ data: [{ id: "team/claude-haiku-4-5" }] }),
    });
    const [model] = await discoverModels({
      kind: "openai-chat",
      baseUrl: "https://llm.example.com/v1",
      apiKey: KEY,
      get,
    });
    expect(model).toMatchObject({
      upstreamId: "team/claude-haiku-4-5",
      name: "team/claude-haiku-4-5",
      contextWindow: 200_000,
      maxOutputTokens: 64_000,
      imageInput: true,
      reasoning: true,
      compat: null,
      known: true,
    });
  });

  it("does not copy another provider's compat onto Groq or strict gateway routes", () => {
    const groqKimi = resolveCapabilities(
      "openai-chat",
      "https://api.groq.com/openai/v1",
      "moonshotai/kimi-k2.6",
    );
    expect(groqKimi.compat).toBeNull();

    const gatewayGroq = resolveCapabilities("cloudflare-ai-gateway", null, "groq/deepseek-v4-pro");
    expect(gatewayGroq.compat).toBeNull();
  });
});

describe("detecting a gateway's kind", () => {
  it("finds an OpenAI-compatible list under /v1 when given the bare host", async () => {
    const { get, asked } = network({
      "https://llm.example.com/v1/models": bearer({ data: [{ id: "m-1" }] }),
    });
    const found = await detectEndpoint({ baseUrl: "https://llm.example.com/", apiKey: KEY, get });
    expect(found).toMatchObject({
      kind: "openai-chat",
      baseUrl: "https://llm.example.com/v1",
      models: [expect.objectContaining({ upstreamId: "m-1" })],
    });
    expect(asked).toEqual(["https://llm.example.com/models", "https://llm.example.com/v1/models"]);
  });

  it("falls back to Anthropic's list when only x-api-key opens it", async () => {
    const { get } = network({
      "https://claude-proxy.example.com/v1/models?limit=1000": (headers) =>
        headers["x-api-key"] === KEY
          ? { data: [{ id: "claude-haiku-4-5", display_name: "Claude Haiku 4.5" }] }
          : 401,
    });
    const found = await detectEndpoint({
      baseUrl: "https://claude-proxy.example.com",
      apiKey: KEY,
      get,
    });
    expect(found).toMatchObject({
      kind: "anthropic",
      baseUrl: "https://claude-proxy.example.com",
      models: [expect.objectContaining({ upstreamId: "claude-haiku-4-5", contextWindow: 200_000 })],
    });
  });

  it("says the key was refused rather than that a path was missing", async () => {
    const { get } = network({ "https://llm.example.com/v1/models": () => 401 });
    const refused = detectEndpoint({ baseUrl: "https://llm.example.com/v1", apiKey: "wrong", get });
    await expect(refused).rejects.toBeInstanceOf(DiscoveryError);
    await expect(refused).rejects.toMatchObject({ code: "key_rejected" });
  });
});

describe("tiny-ai-gateway", () => {
  const ROOT = "https://aigw.example.com";
  const LIST = {
    object: "list",
    data: [
      {
        id: "smart",
        object: "model",
        created: 0,
        owned_by: "tiny-ai-gateway",
        format: "anthropic",
        upstream: "anthropic/claude-haiku-4-5",
      },
      {
        id: "openai/gpt-5",
        object: "model",
        created: 0,
        owned_by: "openai",
        format: "openai",
        upstream: "openai/gpt-5",
        context_length: 300_000,
        max_output_tokens: 20_000,
        reasoning: true,
        input_modalities: ["text", "image"],
      },
    ],
  };

  it("lists its models, an alias described by the model behind it", async () => {
    const seen: Record<string, string>[] = [];
    const { get } = network({
      [`${ROOT}/v1/models`]: (headers) => {
        seen.push(headers);
        return LIST;
      },
    });
    const models = await discoverModels({
      kind: "tiny-ai-gateway",
      baseUrl: `${ROOT}/v1`,
      appName: "my-app",
      get,
    });
    // No key: a header the gateway would check and refuse must not go out.
    expect(seen).toEqual([{ "X-App-Name": "my-app" }]);
    expect(models).toEqual([
      expect.objectContaining({
        upstreamId: "smart",
        name: "smart",
        contextWindow: 200_000,
        imageInput: true,
        reasoning: true,
        compat: expect.objectContaining({ api: "anthropic-messages" }),
      }),
      expect.objectContaining({
        upstreamId: "openai/gpt-5",
        contextWindow: 300_000,
        maxOutputTokens: 20_000,
        imageInput: true,
        reasoning: true,
        compat: null,
      }),
    ]);
  });

  it.each([ROOT, `${ROOT}/`, `${ROOT}/v1`])("is recognised at %s", async (baseUrl) => {
    const { get } = network({ [`${ROOT}/v1/models`]: bearer(LIST) });
    const found = await detectEndpoint({ baseUrl, apiKey: KEY, get });
    expect(found).toMatchObject({ kind: "tiny-ai-gateway", baseUrl: ROOT });
    expect(found.models.map((m) => m.upstreamId)).toEqual(["smart", "openai/gpt-5"]);
  });

  it("is not mistaken for a gateway that only shares its model names", async () => {
    const { get } = network({
      [`${ROOT}/v1/models`]: bearer({
        data: [
          { id: "openai/gpt-5", owned_by: "openai" },
          { id: "llama3", owned_by: "library" },
        ],
      }),
    });
    const found = await detectEndpoint({ baseUrl: ROOT, apiKey: KEY, get });
    expect(found.kind).toBe("openai-chat");
  });
});
