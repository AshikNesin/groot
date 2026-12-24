import { execFile } from "node:child_process";
import { lookup } from "node:dns/promises";
import { BlockList, isIPv6 } from "node:net";
import { promisify } from "node:util";
import { z } from "zod";
import { gatewayAccount, hasGatewayEnv, type ClientAccount, type GatewayEnv } from "./account";
import type { DiscoveryGet } from "./discovery";
import { appNameHeaders } from "./tiny-ai-gateway";

/** Finds a tiny-ai-gateway on the machine's own tailnet. Node only. */

const GATEWAY_NAME = "tiny-ai-gateway";
/** Tailscale adds `-1`, `-2`, … when a node with the same name joined before. */
const GATEWAY_LABEL = /^tiny-ai-gateway(?:-\d+)?$/;

const TAILSCALE_BINARIES = [
  "tailscale",
  "/opt/homebrew/bin/tailscale",
  "/usr/local/bin/tailscale",
  "/Applications/Tailscale.app/Contents/MacOS/Tailscale",
];

const CLI_TIMEOUT_MS = 1_500;
const LOOKUP_TIMEOUT_MS = 2_000;
const PROBE_TIMEOUT_MS = 2_000;

export interface TailnetGateway {
  baseUrl: string;
  /** Whether it answers this machine without a key. */
  keyless: boolean;
}

export interface FindTailnetGatewayOptions {
  /** Names the app on the gateway's usage page. */
  appName: string;
  get?: DiscoveryGet;
  /** The output of `tailscale status --json`, or nothing without the CLI. */
  tailscaleStatus?: () => Promise<string | undefined>;
  resolveHost?: (host: string) => Promise<string[]>;
}

const statusSchema = z.object({
  MagicDNSSuffix: z.string().min(1),
  Peer: z
    .record(z.string(), z.object({ DNSName: z.string(), Online: z.boolean().optional() }))
    .nullish(),
});

async function readTailscaleStatus(): Promise<string | undefined> {
  for (const binary of TAILSCALE_BINARIES) {
    try {
      const { stdout } = await promisify(execFile)(binary, ["status", "--json"], {
        timeout: CLI_TIMEOUT_MS,
        maxBuffer: 4 * 1024 * 1024,
      });
      return stdout;
    } catch {
      // Not installed there, or Tailscale is stopped.
    }
  }
  return undefined;
}

/**
 * The full names of the online gateways on this tailnet. A machine shared in
 * from another tailnet has another suffix, so its name is never trusted.
 */
function gatewayPeers(status: string | undefined): string[] {
  if (!status) return [];
  let json: unknown;
  try {
    json = JSON.parse(status);
  } catch {
    return [];
  }
  const parsed = statusSchema.safeParse(json);
  if (!parsed.success) return [];
  const suffix = `.${parsed.data.MagicDNSSuffix}`;
  return Object.values(parsed.data.Peer ?? {})
    .filter((peer) => peer.Online)
    .map((peer) => peer.DNSName.replace(/\.$/, ""))
    .filter((name) => name.endsWith(suffix) && GATEWAY_LABEL.test(name.slice(0, -suffix.length)))
    .toSorted((a, b) => a.length - b.length || a.localeCompare(b));
}

const TAILNET = new BlockList();
TAILNET.addSubnet("100.64.0.0", 10, "ipv4");
TAILNET.addSubnet("fd7a:115c:a1e0::", 48, "ipv6");

const resolveWithSystem = async (host: string) =>
  (await lookup(host, { all: true })).map(({ address }) => address);

/** False for a name that some other network's DNS answers. */
async function isOnTailnet(
  host: string,
  resolveHost: (host: string) => Promise<string[]>,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<string[]>((resolve) => {
    timer = setTimeout(() => resolve([]), LOOKUP_TIMEOUT_MS);
  });
  try {
    const addresses = await Promise.race([resolveHost(host), late]);
    return (
      addresses.length > 0 &&
      addresses.every((address) => TAILNET.check(address, isIPv6(address) ? "ipv6" : "ipv4"))
    );
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const getWithFetch: DiscoveryGet = async (url, headers) => {
  const response = await fetch(url, {
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
  });
  return { status: response.status, body: await response.text() };
};

const healthSchema = z.object({ status: z.literal("ok") });

async function probe(
  baseUrl: string,
  get: DiscoveryGet,
  headers: Record<string, string>,
): Promise<TailnetGateway | undefined> {
  try {
    const health = await get(`${baseUrl}/health`, headers);
    if (health.status !== 200 || !healthSchema.safeParse(JSON.parse(health.body)).success) {
      return undefined;
    }
    const models = await get(`${baseUrl}/v1/models`, headers);
    return { baseUrl, keyless: models.status === 200 };
  } catch {
    return undefined;
  }
}

/**
 * The tiny-ai-gateway on this machine's tailnet, one that needs no key first.
 * Its machines are found with the Tailscale CLI, or by the MagicDNS name
 * `tiny-ai-gateway` where there is no CLI, as in a container.
 */
export async function findTailnetGateway(
  options: FindTailnetGatewayOptions,
): Promise<TailnetGateway | undefined> {
  const {
    get = getWithFetch,
    tailscaleStatus = readTailscaleStatus,
    resolveHost = resolveWithSystem,
  } = options;
  const headers = appNameHeaders(options.appName);
  const peers = gatewayPeers(await tailscaleStatus());
  const hosts = peers.length > 0 ? peers : [GATEWAY_NAME];
  const found = await Promise.all(
    hosts.map(async (host) => {
      if (!(await isOnTailnet(host, resolveHost))) return undefined;
      // No certificate can name a bare host, so only a full name is tried on https.
      const secure = host.includes(".") ? await probe(`https://${host}`, get, headers) : undefined;
      return secure ?? probe(`http://${host}`, get, headers);
    }),
  );
  const gateways = found.filter((gateway) => gateway !== undefined);
  return gateways.find((gateway) => gateway.keyless) ?? gateways[0];
}

/**
 * `gatewayAccount`, with a tailnet's tiny-ai-gateway where env names no gateway.
 * One that asks for a key is not used: set `TINY_AIGW_BASE_URL` and its key.
 */
export async function gatewayAccountOrTailnet(
  env: GatewayEnv,
  options: FindTailnetGatewayOptions,
): Promise<ClientAccount> {
  const { appName } = options;
  if (hasGatewayEnv(env)) return gatewayAccount(env, { appName });
  const found = await findTailnetGateway(options);
  return gatewayAccount(found?.keyless ? { TINY_AIGW_BASE_URL: found.baseUrl } : env, { appName });
}
