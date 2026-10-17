/**
 * The datasource provider the generated Prisma client was built for.
 *
 * `prisma generate` bakes the schema's `datasource db { provider = ... }`
 * value into the emitted client config as `activeProvider`. Prisma exports
 * no public read for it, so this probes a throwaway construction with the
 * `__internal.configOverride` hook (documented for tooling): the hook runs
 * before the driver-adapter requirement, hands us the config object, and the
 * probe then throws for lacking an adapter — which is fine, the value is
 * already captured and the probe never connected to anything.
 *
 * The assertion in client.ts consumes this to fail boot fast when the
 * generated provider contradicts the DATABASE_URL scheme.
 */
import { PrismaClient } from "../../generated/prisma/client";

let captured: string | undefined;

type ProbeOptions = {
  __internal?: {
    configOverride?: (config: { activeProvider?: string }) => { activeProvider?: string };
  };
};

const ProbeClient = PrismaClient as unknown as new (options: ProbeOptions) => PrismaClient;

try {
  new ProbeClient({
    __internal: {
      configOverride: (config) => {
        captured = config.activeProvider;
        return config;
      },
    },
  });
} catch {
  // Expected: the probe carries no adapter. activeProvider was captured
  // before the constructor's adapter check.
}

export const generatedProvider: string = captured ?? "unknown";
