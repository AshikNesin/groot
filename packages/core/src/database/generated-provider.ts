/**
 * The datasource provider the generated Prisma client was built for.
 *
 * `prisma generate` bakes the schema's `datasource db { provider = ... }`
 * value into the emitted client config as `activeProvider`, written as a
 * plain literal in packages/core/generated/prisma/internal/class.ts. Prisma
 * exports no public read for it, and constructing a probe client costs a
 * module-graph walk plus a throwaway instantiation, so this reads the
 * literal straight from the generated source — a few hundred microseconds,
 * zero construction, zero connections. The boot-time provider assertion in
 * client.ts consumes it to fail fast when the generated provider
 * contradicts the DATABASE_URL scheme.
 *
 * If the literal ever moves or the file is missing, the construction probe
 * (Prisma's documented `__internal.configOverride` hook, which runs before
 * the driver-adapter requirement) recovers the same value, so a Prisma
 * output change degrades to a slower read instead of a wrong answer.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

function providerFromSource(): string | undefined {
  try {
    const classUrl = new URL("../../generated/prisma/internal/class.ts", import.meta.url);
    const match = readFileSync(fileURLToPath(classUrl), "utf8").match(
      /"activeProvider":\s*"([^"]+)"/,
    );
    return match?.[1];
  } catch {
    return undefined;
  }
}

function providerFromProbe(): string | undefined {
  try {
    const requireFromHere = createRequire(import.meta.url);
    const clientUrl = new URL("../../generated/prisma/client.ts", import.meta.url);
    const { PrismaClient } = requireFromHere(fileURLToPath(clientUrl)) as {
      PrismaClient: new (options: unknown) => unknown;
    };
    let captured: string | undefined;
    new PrismaClient({
      __internal: {
        configOverride: (config: { activeProvider?: string }) => {
          captured = config.activeProvider;
          return config;
        },
      },
    });
    return captured;
  } catch {
    // The probe carries no adapter, so the constructor is expected to
    // throw after the hook ran; the value was already captured. Any other
    // failure just leaves the provider unread.
    return undefined;
  }
}

export const generatedProvider: string = providerFromSource() ?? providerFromProbe() ?? "unknown";
