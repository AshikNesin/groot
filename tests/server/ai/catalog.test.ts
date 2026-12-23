import { describe, expect, it } from "vite-plus/test";
import {
  buildProviders,
  createModels,
  classifierProviderId,
  createModelCatalog,
  testUnsavedModel,
  type ExtraKinds,
  type ModelConfig,
  type RoleSpecs,
} from "@groot/ai";
import { discoverModels, resolveCapabilities } from "@groot/ai/discovery";
import { account, row } from "./fixtures";

type Role = "bot_default" | "memory_capture" | "chat_title" | "vision" | "classifier" | "self_heal";

/** tiny-agents' roles, as an app declares them. */
const ROLES: RoleSpecs<Role> = {
  bot_default: { fallback: [{ first: "chat" }] },
  memory_capture: { fallback: [{ context: "bot" }, { role: "bot_default" }] },
  chat_title: { fallback: [{ context: "bot" }, { role: "bot_default" }] },
  self_heal: { fallback: [{ context: "bot" }, { role: "bot_default" }] },
  vision: { fallback: [{ first: "vision" }] },
  classifier: {
    accepts: ["classifier", "chat"],
    fallback: [
      { first: "classifier" },
      { setting: "self_heal" },
      { setting: "chat_title" },
      { context: "bot" },
      { role: "bot_default" },
    ],
  },
};

const credentials = { resolve: async (id: string) => `key-${id}` };

function catalogOf(config: ModelConfig<Role>) {
  const models = createModels();
  for (const provider of buildProviders(config, credentials)) models.setProvider(provider);
  return { catalog: createModelCatalog(config, models, ROLES), models };
}

const base: ModelConfig<Role> = {
  providers: [
    account({ id: "anth", name: "Anthropic · Work", kind: "anthropic" }),
    account({ id: "oai", name: "OpenAI", kind: "openai-responses" }),
  ],
  models: [
    row({ id: "sonnet", providerId: "anth", upstreamId: "claude-sonnet-4-6", imageInput: true }),
    row({ id: "gpt", providerId: "oai", upstreamId: "gpt-5" }),
    row({ id: "gpt-old", providerId: "oai", upstreamId: "gpt-4", missing: true }),
  ],
  roles: {},
};

describe("Model catalog", () => {
  it("lists models by account name and routes each to its account's pi provider", () => {
    const { catalog } = catalogOf(base);
    expect(catalog.list().map((m) => m.id)).toEqual(["sonnet", "gpt", "gpt-old"]);
    expect(catalog.get("sonnet")).toMatchObject({
      providerName: "Anthropic · Work",
      providerKind: "anthropic",
      vision: true,
      available: true,
    });
    expect(catalog.route("gpt")).toEqual({ providerId: "oai", upstreamId: "gpt-5" });
    expect(catalog.piModel("sonnet")).toMatchObject({
      id: "claude-sonnet-4-6",
      provider: "anth",
      api: "anthropic-messages",
      baseUrl: "https://api.anthropic.com",
      input: ["text", "image"],
    });
  });

  it("says why a model can't run, and routes nothing for it", () => {
    const { catalog } = catalogOf({
      ...base,
      providers: base.providers.map((p) =>
        p.id === "anth"
          ? { ...p, status: "locked" as const }
          : p.id === "oai"
            ? { ...p, enabled: false }
            : p,
      ),
    });
    expect(catalog.get("sonnet")).toMatchObject({ available: false, unavailableReason: "locked" });
    expect(catalog.get("gpt")).toMatchObject({ unavailableReason: "disabled" });
    expect(catalog.route("sonnet")).toBeUndefined();
    expect(catalogOf(base).catalog.get("gpt-old")).toMatchObject({ unavailableReason: "missing" });
  });

  it("resolves roles with their documented fallbacks", () => {
    const { catalog } = catalogOf(base);
    expect(catalog.forRole("bot_default")?.id).toBe("sonnet");
    expect(catalog.forRole("vision")?.id).toBe("sonnet");
    expect(catalog.forRole("chat_title", { bot: "gpt" })?.id).toBe("gpt");
    expect(catalog.forRole("memory_capture", { bot: "gpt" })?.id).toBe("gpt");
    expect(catalog.forRole("classifier")?.id).toBe("sonnet");
    expect(catalog.roleIsSet("classifier")).toBe(false);

    const set = catalogOf({ ...base, roles: { bot_default: "gpt", chat_title: "gpt" } }).catalog;
    expect(set.forRole("bot_default")?.id).toBe("gpt");
    expect(set.forRole("chat_title", { bot: "sonnet" })?.id).toBe("gpt");
    expect(set.forRole("classifier")?.id).toBe("gpt");
    expect(set.roleIsSet("chat_title")).toBe(true);
    expect(set.roleIsSet("classifier")).toBe(false);
    expect(set.roleIsSet("vision")).toBe(false);
  });

  it("resolves the classifier role across dedicated classifiers and chat fallbacks", () => {
    const empty = catalogOf({ providers: [], models: [], roles: {} }).catalog;
    expect(empty.forRole("classifier")).toBeUndefined();
    expect(empty.roleIsSet("classifier")).toBe(false);

    const withClassifier: ModelConfig<Role> = {
      ...base,
      providers: [
        ...base.providers,
        account({
          id: "gw",
          name: "Gateway",
          kind: "cloudflare-ai-gateway",
          settings: { accountId: "acc", gatewayId: "gate" },
        }),
      ],
      models: [
        ...base.models,
        row({ id: "jev", providerId: "gw", upstreamId: "typesafe/jev", type: "classifier" }),
      ],
      roles: {},
    };

    const autoClassifier = catalogOf(withClassifier).catalog;
    expect(autoClassifier.forRole("classifier")?.id).toBe("jev");
    expect(autoClassifier.roleIsSet("classifier")).toBe(false);

    const explicitClassifier = catalogOf({
      ...withClassifier,
      roles: { classifier: "jev" },
    }).catalog;
    expect(explicitClassifier.forRole("classifier")?.id).toBe("jev");
    expect(explicitClassifier.roleIsSet("classifier")).toBe(true);

    const explicitChat = catalogOf({
      ...withClassifier,
      roles: { classifier: "gpt" },
    }).catalog;
    expect(explicitChat.forRole("classifier")?.id).toBe("gpt");
    expect(explicitChat.roleIsSet("classifier")).toBe(true);

    const disabledClassifier = catalogOf({
      ...withClassifier,
      models: withClassifier.models.map((m) => (m.id === "jev" ? { ...m, enabled: false } : m)),
      roles: { self_heal: "gpt", chat_title: "sonnet" },
    }).catalog;
    expect(disabledClassifier.forRole("classifier")?.id).toBe("gpt");
    expect(disabledClassifier.roleIsSet("classifier")).toBe(false);

    const viaChatTitle = catalogOf({ ...base, roles: { chat_title: "gpt" } }).catalog;
    expect(viaChatTitle.forRole("classifier", { bot: "sonnet" })?.id).toBe("gpt");

    const viaBot = catalogOf(base).catalog;
    expect(viaBot.forRole("classifier", { bot: "gpt" })?.id).toBe("gpt");
    expect(viaBot.forRole("classifier")?.id).toBe("sonnet");

    const missingExplicit = catalogOf({ ...base, roles: { classifier: "gpt-old" } }).catalog;
    expect(missingExplicit.roleIsSet("classifier")).toBe(false);
    expect(missingExplicit.forRole("classifier")?.id).toBe("sonnet");
  });

  /** The six roles as tiny-agents' catalog hardcoded them, over the same models. */
  function hardcoded(config: ModelConfig<Role>, role: Role, bot?: string): string | undefined {
    const { catalog } = catalogOf(config);
    const usable = (id: string | undefined, type = "chat") => {
      const model = id ? catalog.get(id) : undefined;
      return model?.available && model.type === type ? id : undefined;
    };
    const first = (type: string, vision = false) =>
      catalog
        .list()
        .find((m) => m.type === type && m.enabled && m.available && (!vision || m.vision))?.id;
    const set = config.roles[role];
    const botDefault = () => usable(config.roles.bot_default) ?? first("chat");
    if (role === "bot_default") return botDefault();
    if (role === "vision") return usable(set) ?? first("chat", true);
    if (role !== "classifier") return usable(set) ?? usable(bot) ?? botDefault();
    return (
      usable(set, "classifier") ??
      usable(set) ??
      first("classifier") ??
      usable(config.roles.self_heal) ??
      usable(config.roles.chat_title) ??
      usable(bot) ??
      botDefault()
    );
  }

  it("falls back exactly as the hardcoded roles did, whatever is chosen", () => {
    const names = Object.keys(ROLES) as Role[];
    const picks = [undefined, "gpt", "off", "gone", "jev"];
    const providers = [
      ...base.providers,
      account({
        id: "gw",
        kind: "cloudflare-ai-gateway",
        settings: { accountId: "acc", gatewayId: "gate" },
      }),
    ];
    for (const classifierEnabled of [true, false]) {
      const models = [
        ...base.models.filter((m) => m.id !== "gpt-old"),
        row({ id: "off", providerId: "oai", enabled: false, imageInput: true }),
        row({ id: "gone", providerId: "oai", missing: true }),
        row({
          id: "jev",
          providerId: "gw",
          upstreamId: "typesafe/jev",
          type: "classifier",
          enabled: classifierEnabled,
        }),
      ];
      for (const role of names) {
        // The settings any fallback of the role reads, in every combination.
        for (const own of picks) {
          for (const other of picks) {
            for (const title of picks) {
              for (const bot of picks) {
                const roles = {
                  bot_default: other,
                  self_heal: other,
                  chat_title: title,
                  [role]: own,
                };
                const config = { providers, models, roles };
                expect(
                  catalogOf(config).catalog.forRole(role, { bot })?.id,
                  JSON.stringify({ role, roles, bot, classifierEnabled }),
                ).toBe(hardcoded(config, role, bot));
              }
            }
          }
        }
      }
    }
  });

  it("answers with nothing when roles only fall back on each other", () => {
    const { models } = catalogOf(base);
    const catalog = createModelCatalog({ ...base, roles: {} }, models, {
      a: { fallback: [{ role: "b" }] },
      b: { fallback: [{ role: "a" }] },
    });
    expect(catalog.forRole("a")).toBeUndefined();
  });

  it("skips a role whose model can't run", () => {
    const { catalog } = catalogOf({ ...base, roles: { bot_default: "gpt-old" } });
    expect(catalog.forRole("bot_default")?.id).toBe("sonnet");
  });

  it("can answer once some chat model can run", () => {
    expect(catalogOf(base).catalog.canAnswer()).toBe(true);
    expect(catalogOf({ providers: [], models: [], roles: {} }).catalog.canAnswer()).toBe(false);
  });

  it("lists accounts with their status and model count, never a key", () => {
    const summaries = catalogOf(base).catalog.providers();
    expect(summaries.find((p) => p.id === "oai")).toEqual({
      id: "oai",
      name: "OpenAI",
      kind: "openai-responses",
      status: "ok",
      enabled: true,
      modelCount: 2,
    });
    expect(JSON.stringify(summaries)).not.toContain("key-");
  });
});

describe("Provider kinds", () => {
  it("builds nothing for a disabled account", () => {
    const ids = buildProviders(
      {
        ...base,
        providers: base.providers.map((p) => (p.id === "oai" ? { ...p, enabled: false } : p)),
      },
      credentials,
    ).map((p) => p.id);
    expect(ids).toEqual(["anth"]);
  });

  it("leaves a kind without an API to the app, and builds one with it", () => {
    const kinds: ExtraKinds = {
      plugin: {
        label: "Plugin",
        defaults: { contextWindow: 128_000, maxOutputTokens: 16_384 },
      },
      house: {
        label: "House",
        api: "openai-completions",
        defaultBaseUrl: "https://llm.example.com/v1",
        defaults: { contextWindow: 64_000, maxOutputTokens: 4_096 },
      },
    };
    const providers = buildProviders(
      {
        providers: [account({ id: "p", kind: "plugin" }), account({ id: "h", kind: "house" })],
        models: [row({ id: "m", providerId: "h" })],
        roles: {},
      },
      credentials,
      { kinds },
    );
    expect(providers.map((p) => p.id)).toEqual(["h"]);
    expect(providers[0]!.getModels()[0]).toMatchObject({
      api: "openai-completions",
      baseUrl: "https://llm.example.com/v1",
    });
    expect(resolveCapabilities("house", null, "unheard-of", undefined, kinds)).toMatchObject({
      contextWindow: 64_000,
      maxOutputTokens: 4_096,
      known: false,
    });
  });

  it("resolves an account's key through the resolver, per request", async () => {
    const models = createModels();
    for (const provider of buildProviders(base, credentials)) models.setProvider(provider);
    const auth = await models.getAuth("anth");
    expect(auth).toMatchObject({ auth: { apiKey: "key-anth" } });
  });

  it("routes a gateway route's models through its gateway account, on the gateway's key", async () => {
    const config: ModelConfig = {
      providers: [
        account({
          id: "gw",
          kind: "cloudflare-ai-gateway",
          settings: { accountId: "acc", gatewayId: "gate" },
        }),
        account({
          id: "zai",
          kind: "openai-chat",
          hasCredential: false,
          viaProviderId: "gw",
          settings: { upstream: "custom-zai", basePath: "/api/coding/paas/v4/" },
        }),
      ],
      models: [
        row({ id: "glm", providerId: "zai", upstreamId: "glm-5.3-flash" }),
        row({ id: "jev", providerId: "gw", upstreamId: "typesafe/jev", type: "classifier" }),
      ],
      roles: { classifier: "jev" },
    };
    const { catalog, models } = catalogOf(config);
    expect(catalog.piModel("glm")?.baseUrl).toBe(
      "https://gateway.ai.cloudflare.com/v1/acc/gate/custom-zai/api/coding/paas/v4",
    );
    expect(await models.getAuth("zai")).toMatchObject({
      auth: { headers: { "cf-aig-authorization": "Bearer key-gw", Authorization: null } },
    });
    expect(catalog.route("jev")?.providerId).toBe(classifierProviderId("gw"));
    expect(catalog.classifierModel("jev")).toMatchObject({
      id: "typesafe/jev",
      baseUrl: "https://api.cloudflare.com/client/v4/accounts/acc/ai",
    });
  });

  it("sends a keyless account's requests without a key", async () => {
    const models = createModels();
    const config: ModelConfig = {
      providers: [
        account({
          id: "ollama",
          kind: "openai-chat",
          baseUrl: "http://localhost:11434/v1",
          hasCredential: false,
        }),
      ],
      models: [row({ id: "llama", providerId: "ollama" })],
      roles: {},
    };
    for (const provider of buildProviders(config, credentials)) models.setProvider(provider);
    expect(await models.getAuth("ollama")).toMatchObject({ auth: { apiKey: "no-key" } });
  });
});

describe("Cloudflare AI Gateway accounts", () => {
  const gateway = account({
    id: "gw",
    kind: "cloudflare-ai-gateway",
    settings: {
      accountId: "acc",
      gatewayId: "gate",
      customProviders: [{ slug: "custom-zai-coding-plan", basePath: "api/coding/paas/v4" }],
    },
  });
  const config: ModelConfig = {
    providers: [gateway],
    models: [
      row({ id: "sonnet", providerId: "gw", upstreamId: "claude-sonnet-5-5", reasoning: true }),
      row({ id: "glm", providerId: "gw", upstreamId: "custom-zai-coding-plan/glm-5.3-flash" }),
      row({ id: "jev", providerId: "gw", upstreamId: "typesafe/jev-1.14.0", type: "classifier" }),
    ],
    roles: {},
  };

  it("serves a custom provider's model from its own gateway URL, under its bare id", () => {
    const { catalog } = catalogOf(config);
    expect(catalog.route("glm")).toEqual({
      providerId: "gw:custom-zai-coding-plan",
      upstreamId: "glm-5.3-flash",
    });
    expect(catalog.piModel("glm")).toMatchObject({
      id: "glm-5.3-flash",
      api: "openai-completions",
      baseUrl:
        "https://gateway.ai.cloudflare.com/v1/acc/gate/custom-zai-coding-plan/api/coding/paas/v4",
    });
    expect(catalog.route("sonnet")).toMatchObject({
      providerId: "gw",
      upstreamId: "claude-sonnet-5-5",
    });
  });

  it("routes a custom provider's model added by id, unset in the settings, to its own URL", () => {
    const { catalog } = catalogOf({
      ...config,
      providers: [{ ...gateway, settings: { accountId: "acc", gatewayId: "gate" } }],
    });
    expect(catalog.route("glm")).toMatchObject({
      providerId: "gw:custom-zai-coding-plan",
      upstreamId: "glm-5.3-flash",
    });
    expect(catalog.piModel("glm")?.baseUrl).toBe(
      "https://gateway.ai.cloudflare.com/v1/acc/gate/custom-zai-coding-plan",
    );
  });

  it("sends a custom provider's requests on the gateway's token", async () => {
    const { models } = catalogOf(config);
    expect(await models.getAuth("gw:custom-zai-coding-plan")).toMatchObject({
      auth: { headers: { "cf-aig-authorization": "Bearer key-gw", Authorization: null } },
    });
  });

  it("never sends thinking 'disabled' to a model that always thinks adaptively", () => {
    const sonnet = catalogOf(config).catalog.piModel("sonnet")!;
    expect(sonnet.thinkingLevelMap).toMatchObject({ off: null });
  });

  it("gives a gateway Claude model Anthropic's native tool changes, whatever flags its row sets", () => {
    const { catalog } = catalogOf({
      ...config,
      models: config.models.map((model) =>
        model.id === "sonnet" ? { ...model, compat: { supportsStrictMode: false } } : model,
      ),
    });
    expect(catalog.piModel("sonnet")?.compat).toMatchObject({
      supportsStrictMode: false,
      supportsMidConvoToolChanges: true,
    });
  });

  it("takes a custom model's capabilities from what pi-ai knows of its name", () => {
    expect(
      resolveCapabilities("cloudflare-ai-gateway", null, "custom-zai-coding-plan/glm-5.3-flash"),
    ).toMatchObject({
      known: true,
      reasoning: true,
      compat: expect.objectContaining({ thinkingFormat: "zai" }),
    });
  });

  it("names the gateway's Workers AI models so they aren't mistaken for the owner's", async () => {
    const found = await discoverModels({
      kind: "cloudflare-ai-gateway",
      baseUrl: null,
      get: async () => ({ status: 500, body: "" }),
    });
    expect(
      found.find((m) => m.upstreamId === "workers-ai/@cf/zai-org/glm-5.3-flash")?.name,
    ).toMatch(/\(Workers AI\)$/);
  });
});

describe("prompt caching on Claude models reached through an aggregator", () => {
  async function requestBody(config: ModelConfig, modelId: string) {
    const { catalog, models } = catalogOf(config);
    const bodies: unknown[] = [];
    const fetch = async (_url: string | URL | Request, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response("{}", { status: 400 });
    };
    await models.completeSimple(
      catalog.piModel(modelId)!,
      {
        systemPrompt: "You are a bot.",
        messages: [
          {
            role: "user",
            content: [{ type: "text", text: "hi" }],
            timestamp: 1,
          },
        ],
      },
      { fetch, maxRetries: 0 } as Parameters<typeof models.completeSimple>[2],
    );
    return JSON.stringify(bodies[0]);
  }

  it("sends a gateway anthropic/ model to Cloudflare's native Anthropic endpoint, which caches", () => {
    const { catalog } = catalogOf({
      providers: [
        account({
          id: "gw",
          kind: "cloudflare-ai-gateway",
          settings: { accountId: "acc", gatewayId: "gate" },
        }),
      ],
      models: [
        row({
          id: "opus",
          providerId: "gw",
          upstreamId: "anthropic/claude-opus-5-5",
        }),
      ],
      roles: {},
    });
    expect(catalog.route("opus")).toMatchObject({
      providerId: "gw",
      upstreamId: "claude-opus-5-5",
    });
    expect(catalog.piModel("opus")).toMatchObject({
      id: "claude-opus-5-5",
      api: "anthropic-messages",
      baseUrl:
        "https://gateway.ai.cloudflare.com/v1/{CLOUDFLARE_ACCOUNT_ID}/{CLOUDFLARE_GATEWAY_ID}/anthropic",
    });
  });

  it("tests an unsaved gateway anthropic/ model on the native endpoint", async () => {
    const urls: string[] = [];
    const fetch = async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response("{}", { status: 400 });
    };
    await testUnsavedModel(
      {
        providers: [
          account({
            id: "gw",
            kind: "cloudflare-ai-gateway",
            settings: { accountId: "acc", gatewayId: "gate" },
          }),
        ],
        models: [
          row({
            id: "opus",
            providerId: "gw",
            upstreamId: "anthropic/claude-opus-5-5",
          }),
        ],
        roles: {},
      },
      credentials,
      "gw",
      "anthropic/claude-opus-5-5",
      { fetch },
    );
    expect(urls).toEqual([
      expect.stringContaining("gateway.ai.cloudflare.com/v1/acc/gate/anthropic/v1/messages"),
    ]);
  });

  it("marks cache breakpoints on Claude models served by OpenRouter", async () => {
    const body = await requestBody(
      {
        providers: [
          account({
            id: "or",
            kind: "openai-chat",
            baseUrl: "https://openrouter.ai/api/v1",
          }),
        ],
        models: [
          row({
            id: "opus",
            providerId: "or",
            upstreamId: "anthropic/claude-opus-5.5",
          }),
        ],
        roles: {},
      },
      "opus",
    );
    expect(body).toContain('"cache_control":{"type":"ephemeral"}');
  });
});
