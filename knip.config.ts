import type { KnipConfig } from "knip";
import { isChildProject } from "./scripts/check-changesets.mjs";

const config: KnipConfig = {
  rules: {
    dependencies: "off",
    devDependencies: "off",
    optionalPeerDependencies: "off",
    unlisted: "off",
    binaries: "off",
  },
  workspaces: {
    ".": {
      entry: [
        "scripts/**/*.{ts,mjs,cjs}",
        ".groot/*.ts",
        "tests/**/*.{test,spec}.{ts,tsx}",
        "tests/{server,client}/setup.ts",
        "tests/server/checks/isolation-probes/*.probe.ts",
        "tests/e2e/**/*.ts",
        "tests/kit-consumers/consumer.tsx",
        "playwright.headless.config.ts",
        "vitest.config.server.ts",
        // A child project's own helpers for the tests it writes. The kit's tests
        // do not import them, so a child may use only some of the exports.
        ...(isChildProject(import.meta.dirname) ? ["tests/server/helpers.ts"] : []),
      ],
      project: ["scripts/**/*.{ts,tsx,mjs,cjs}", "tests/**/*.{ts,tsx}", "*.{ts,mjs}"],
    },
    "apps/web": {
      entry: ["src/server/entry.worker.ts", "src/server/db/schema.ts"],
      project: ["src/**/*.{ts,tsx}"],
    },
    "packages/*": {
      project: ["src/**/*.{ts,tsx}"],
    },
  },
};

export default config;
