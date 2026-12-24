import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { AI } from "@groot/ai";
import type { DiscoveryGet } from "@groot/ai/discovery";
import {
  findTailnetGateway,
  gatewayAccountOrTailnet,
  type FindTailnetGatewayOptions,
} from "@groot/ai/node";
import { openAiText, recordingFetch } from "./fixtures";

const FULL = "tiny-ai-gateway.tail1234.ts.net";

interface Peer {
  name: string;
  online?: boolean;
}

const status = (...peers: Peer[]) =>
  JSON.stringify({
    MagicDNSSuffix: "tail1234.ts.net",
    Peer: Object.fromEntries(
      peers.map(({ name, online = true }, i) => [
        `key${i}`,
        { DNSName: `${name}.`, Online: online },
      ]),
    ),
  });

/** Gateways by root URL; the value is the status of a keyless `/v1/models`. */
function tailnet(
  gateways: Record<string, number>,
  options: { cli?: string; addresses?: string[] } = {},
) {
  const asked: { url: string; headers: Record<string, string> }[] = [];
  const get: DiscoveryGet = async (url, headers) => {
    asked.push({ url, headers });
    const root = new URL(url).origin;
    const models = gateways[root];
    if (models === undefined) throw new Error("connection refused");
    if (url === `${root}/health`) return { status: 200, body: '{"status":"ok"}' };
    return { status: models, body: '{"object":"list","data":[]}' };
  };
  const search: FindTailnetGatewayOptions = {
    appName: "my-app",
    get,
    tailscaleStatus: async () => options.cli,
    resolveHost: async () => options.addresses ?? ["100.101.102.103"],
  };
  return { asked, search };
}

afterEach(() => vi.unstubAllGlobals());

describe("findTailnetGateway", () => {
  it("finds an online gateway with the Tailscale CLI, on https where it has a certificate", async () => {
    const cli = status({ name: "laptop.tail1234.ts.net" }, { name: FULL });
    const { asked, search } = tailnet(
      { [`https://${FULL}`]: 200, [`http://${FULL}`]: 200 },
      { cli },
    );
    expect(await findTailnetGateway(search)).toEqual({ baseUrl: `https://${FULL}`, keyless: true });
    expect(asked).toEqual([
      { url: `https://${FULL}/health`, headers: { "X-App-Name": "my-app" } },
      { url: `https://${FULL}/v1/models`, headers: { "X-App-Name": "my-app" } },
    ]);
  });

  it("uses http when the tailnet has no certificates", async () => {
    const { search } = tailnet({ [`http://${FULL}`]: 200 }, { cli: status({ name: FULL }) });
    expect(await findTailnetGateway(search)).toEqual({ baseUrl: `http://${FULL}`, keyless: true });
  });

  it("asks for the MagicDNS name where there is no CLI", async () => {
    const { search } = tailnet({ "http://tiny-ai-gateway": 200 });
    expect(await findTailnetGateway(search)).toEqual({
      baseUrl: "http://tiny-ai-gateway",
      keyless: true,
    });
  });

  it("reports a gateway that wants a key, after one that does not", async () => {
    const second = "tiny-ai-gateway-1.tail1234.ts.net";
    const cli = status({ name: FULL }, { name: second });
    const locked = tailnet({ [`http://${FULL}`]: 401 }, { cli });
    expect(await findTailnetGateway(locked.search)).toEqual({
      baseUrl: `http://${FULL}`,
      keyless: false,
    });
    const both = tailnet({ [`http://${FULL}`]: 401, [`http://${second}`]: 200 }, { cli });
    expect(await findTailnetGateway(both.search)).toEqual({
      baseUrl: `http://${second}`,
      keyless: true,
    });
  });

  it.each([
    ["is offline", { name: FULL, online: false }],
    ["is shared in from another tailnet", { name: "tiny-ai-gateway.tail9999.ts.net" }],
    ["only has a similar name", { name: "not-tiny-ai-gateway.tail1234.ts.net" }],
  ])("leaves out a machine that %s", async (_, peer) => {
    const { search } = tailnet(
      { [`http://${peer.name}`]: 200, [`https://${peer.name}`]: 200 },
      { cli: status(peer) },
    );
    expect(await findTailnetGateway(search)).toBeUndefined();
  });

  it.each([[["192.168.1.20"]], [["100.101.102.103", "10.0.0.4"]], [["100.128.0.1"]], [[]]])(
    "sends nothing to a host at %j, which is not on the tailnet",
    async (addresses) => {
      const { asked, search } = tailnet({ "http://tiny-ai-gateway": 200 }, { addresses });
      expect(await findTailnetGateway(search)).toBeUndefined();
      expect(asked).toEqual([]);
    },
  );

  it("accepts a tailnet IPv6 address", async () => {
    const { search } = tailnet(
      { "http://tiny-ai-gateway": 200 },
      { addresses: ["fd7a:115c:a1e0::1"] },
    );
    expect(await findTailnetGateway(search)).toBeDefined();
  });
});

describe("gatewayAccountOrTailnet", () => {
  it("uses the tailnet's gateway when env names none, naming the app on each call", async () => {
    const { search } = tailnet({ "http://tiny-ai-gateway": 200 });
    const account = await gatewayAccountOrTailnet({}, search);
    const { sent, fetch } = recordingFetch(() => openAiText("ok"));
    vi.stubGlobal("fetch", fetch);
    await new AI({ account, model: "openai/gpt-5" }).complete("hi");
    expect(sent[0]!.url).toBe("http://tiny-ai-gateway/v1/chat/completions");
    expect(sent[0]!.headers.get("x-app-name")).toBe("my-app");
    expect(sent[0]!.headers.get("authorization")).toBeNull();
  });

  it("does not search when env names a gateway", async () => {
    const { asked, search } = tailnet({ "http://tiny-ai-gateway": 200 });
    const env = { TINY_AIGW_BASE_URL: "https://gw.example.com" };
    expect(await gatewayAccountOrTailnet(env, search)).toMatchObject({
      baseUrl: "https://gw.example.com",
    });
    await expect(gatewayAccountOrTailnet({ CLOUDFLARE_ACCOUNT_ID: "acc" }, search)).rejects.toThrow(
      /CLOUDFLARE_GATEWAY_ID/,
    );
    expect(asked).toEqual([]);
  });

  it("does not use a gateway that wants a key", async () => {
    const { search } = tailnet({ "http://tiny-ai-gateway": 401 });
    await expect(gatewayAccountOrTailnet({}, search)).rejects.toThrow(/TINY_AIGW_BASE_URL/);
  });
});
