#!/usr/bin/env tsx
/**
 * Fails when a key of `envSchema` (packages/core/src/env.ts) has no line in
 * .env.example, where a commented `# KEY=` counts. The template may hold keys
 * the schema lacks: build-time ones, and the `OTEL_*` ones the exporter reads
 * itself.
 *
 * Both files sync, so this runs in a child project too, unless the child
 * deleted the template or lists it in `additional_exclusions` to keep its own.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import micromatch from "micromatch";
import { loadConfig } from "../.groot/lib/config";
import { envSchema } from "../packages/core/src/env";

const EXAMPLE = ".env.example";

export function undocumentedEnvKeys(schemaKeys: string[], example: string): string[] {
  const documented = new Set(
    [...example.matchAll(/^(?:#\s*)?([A-Z][A-Z0-9_]*)=/gm)].map(([, key]) => key),
  );
  return schemaKeys.filter((key) => !documented.has(key));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const { additional_exclusions } = await loadConfig(root);
  const file = path.join(root, EXAMPLE);
  if (!existsSync(file) || micromatch.isMatch(EXAMPLE, additional_exclusions)) {
    console.log(`env example: ${EXAMPLE} is deleted or excluded from sync, not checked`);
    process.exit(0);
  }
  const keys = Object.keys(envSchema.shape);
  const missing = undocumentedEnvKeys(keys, readFileSync(file, "utf8"));
  for (const key of missing) {
    console.error(
      `${EXAMPLE} has no ${key}, which envSchema in packages/core/src/env.ts reads. Add \`${key}=\`, or \`# ${key}=\` to leave it unset. A child project that keeps its own template lists ${EXAMPLE} in additional_exclusions in .groot/boilerplate-sync.json.`,
    );
  }
  if (missing.length > 0) process.exit(1);
  console.log(`env example: all ${keys.length} envSchema keys are in ${EXAMPLE}`);
}
