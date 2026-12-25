import { defineConfig } from "vite-plus";
import { existsSync } from "node:fs";
import { availableParallelism } from "node:os";
import path from "node:path";
import {
  MODULE_MOCK,
  PROCESS_REGISTRY_AUDIT,
  suitesMatching,
} from "./tests/server/fixtures/isolated-suites";

const rootDir = path.resolve();
// Most server test files wait on timers and child processes, not the CPU.
const WORKERS_PER_CORE = 2;
// Vitest's own 5 s and 10 s fail correct tests while other agents load the machine.
const LOADED_MACHINE_TIMEOUT_MS = 60_000;

// Files that mutate process-wide registries without a reset seam (e.g.
// defineFeature/defineTools adding synthetic features to `listedFeatures()`).
const REGISTRY_MUTATION_SUITES = ["tests/server/core/feature.test.ts"].filter((file) =>
  existsSync(path.join(rootDir, file)),
);

const ISOLATED_SUITES = [
  ...new Set([
    ...suitesMatching("tests/server", MODULE_MOCK),
    ...suitesMatching("tests/server", PROCESS_REGISTRY_AUDIT),
    ...REGISTRY_MUTATION_SUITES,
  ]),
];

// Never reach real services from tests, whatever the shell exports: with real
// Pushover keys in the environment, notification tests can send actual
// test pushes (their fetch spy watches calls, it does not stop them). Remove the
// keys and model settings outright, matching CI, which sets none of them.
// Test workers inherit this process's environment.
for (const key of [
  "PUSHOVER_API_TOKEN",
  "PUSHOVER_USER_KEY",
  "CLOUDFLARE_API_KEY",
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_GATEWAY_ID",
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "SENTRY_DSN",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_SESSION_TOKEN",
  "COPILOT_GITHUB_TOKEN",
  "GEMINI_API_KEY",
  "TINY_AIGW_BASE_URL",
  "TINY_AIGW_API_KEY",
]) {
  delete process.env[key];
}

export default defineConfig({
  root: ".",
  test: {
    environment: "node",
    setupFiles: ["./tests/server/setup.ts"],
    maxWorkers: availableParallelism() * WORKERS_PER_CORE,
    testTimeout: LOADED_MACHINE_TIMEOUT_MS,
    hookTimeout: LOADED_MACHINE_TIMEOUT_MS,
    projects: [
      {
        extends: true,
        test: {
          name: "server",
          include: ["tests/server/**/*.test.ts"],
          exclude: ISOLATED_SUITES,
          // Load the app once per worker, not once per file: the setup gives
          // each file a fresh database copy and fails a file that leaves state
          // behind (tests/server/fixtures/file-isolation.ts).
          isolate: false,
        },
      },
      ...(ISOLATED_SUITES.length > 0
        ? [
            {
              extends: true,
              test: {
                name: "server:isolated",
                include: ISOLATED_SUITES,
              },
            },
          ]
        : []),
      // Files that each leave one thing behind, so tests/server/checks/
      // file-isolation.test.ts can watch the setup fail them. Only that test
      // turns them on.
      ...(process.env.ISOLATION_PROBES === "1"
        ? [
            {
              extends: true,
              test: {
                name: "server:isolation-probes",
                include: ["tests/server/checks/isolation-probes/*.probe.ts"],
                isolate: false,
              },
            },
          ]
        : []),
    ],
  },
  resolve: {
    alias: {
      "@groot/ai": path.resolve(rootDir, "packages/ai/src"),
      "@groot/core": path.resolve(rootDir, "packages/core/src"),
      "@groot/jobs/server": path.resolve(rootDir, "packages/jobs/src/server"),
    },
  },
});
