import { defineConfig } from "vite-plus";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { boundaryOverrides } from "./scripts/lint/boundaries";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const clientSrc = path.resolve(rootDir, "apps/web/src/client");
const packagesDir = path.resolve(rootDir, "packages");
// App name used for Sentry release tags. Derived from package.json so child
// repos that use a different project don't need to fork this config.
const pkgName = JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf-8")).name;

function getSentryRelease() {
  if (process.env.SENTRY_RELEASE) return process.env.SENTRY_RELEASE;
  const sourceVersion = process.env.SOURCE_COMMIT || process.env.SOURCE_VERSION;
  if (sourceVersion) return `${pkgName}@${sourceVersion.slice(0, 7)}`;
  try {
    const sha = execSync("git rev-parse HEAD", { encoding: "utf-8" }).trim();
    return `${pkgName}@${sha.slice(0, 7)}`;
  } catch {
    return undefined;
  }
}

const release = getSentryRelease();
const authToken = process.env.SENTRY_AUTH_TOKEN;

// Shared @groot/* + @ aliases for both the build and the client test runner.
// Duplicated below they drift out of sync; a single source of truth prevents
// the test resolver from resolving a different module shape than the build.
const aliases = [
  { find: "@groot/shell/index.css", replacement: path.resolve(packagesDir, "shell/src/index.css") },
  { find: "@groot/ui", replacement: path.resolve(packagesDir, "ui/src") },
  { find: "@groot/jobs/client", replacement: path.resolve(packagesDir, "jobs/src/client") },
  { find: "@groot/shell", replacement: path.resolve(packagesDir, "shell/src") },
  { find: "@", replacement: clientSrc },
];

export default defineConfig({
  // Git hooks configuration
  staged: {
    "*": "vp check --fix",
    "*.{ts,tsx,css}": "pnpm check:tokens",
  },

  // Vite build configuration - build from apps/web
  root: "apps/web",
  plugins: [
    react(),
    // The Vite plugin, not @tailwindcss/postcss: under PostCSS, Vite rewrites
    // url()s after Tailwind has inlined @imports and lost their source files,
    // so @fontsource's relative ./files/*.woff2 never resolved and the fonts
    // 404'd to index.html in production.
    tailwindcss(),
    ...(release && authToken && process.env.SENTRY_ORG
      ? [
          sentryVitePlugin({
            authToken,
            org: process.env.SENTRY_ORG,
            project: process.env.SENTRY_PROJECT || pkgName,
            release: { name: release },
            sourcemaps: {
              filesToDeleteAfterUpload: ["dist/client/assets/*.map"],
            },
          }),
        ]
      : []),
  ],
  resolve: {
    alias: aliases,
  },
  build: {
    outDir: path.resolve(rootDir, "dist/client"),
    emptyOutDir: false,
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/react-router-dom/")
          ) {
            return "react-vendor";
          }
        },
      },
    },
  },
  server: {
    middlewareMode: true,
    allowedHosts: process.env.PORTLESS_URL
      ? true
      : process.env.VITE_HMR_URL
        ? [process.env.VITE_HMR_URL]
        : undefined,
    ws: process.env.VITE_HMR_URL
      ? {
          protocol: "wss",
          host: process.env.VITE_HMR_URL,
          clientPort: 443,
        }
      : process.env.PORTLESS_URL
        ? (() => {
            try {
              const url = new URL(process.env.PORTLESS_URL);
              return {
                protocol: url.protocol === "https:" ? "wss" : "ws",
                host: url.hostname,
                clientPort: url.port
                  ? parseInt(url.port, 10)
                  : url.protocol === "https:"
                    ? 443
                    : 80,
              };
            } catch {
              return undefined;
            }
          })()
        : undefined,
  },
  publicDir: "./public",

  // Linting configuration
  lint: {
    ignorePatterns: ["dist/**", "node_modules/**"],
    // Type-aware rules read the nearest tsconfig.json that includes the file. An
    // import it cannot resolve is `any`, which hides a promise from them.
    options: { typeAware: true },
    rules: {
      "no-unused-vars": "error",
      // A Drizzle statement is a thenable, not a Promise: without
      // `checkThenables`, `db.delete(x).where(y)` with no `await` passes.
      "typescript/no-floating-promises": ["error", { checkThenables: true }],
      "typescript/no-misused-promises": "error",
      // `typeAware` turns these on as warnings.
      "typescript/no-base-to-string": "off",
      "typescript/no-redundant-type-constituents": "off",
      "typescript/require-array-sort-compare": "off",
      "typescript/unbound-method": "off",
    },
    // The R rules of the AGENTS.md rule table; scripts/lint/boundaries.ts builds them.
    overrides: boundaryOverrides("./scripts/lint/repo-plugin.mjs"),
  },

  // Formatting configuration
  fmt: {
    // CHANGELOG.md files are auto-generated by changesets (`changeset version`).
    // Changesets emits a blank line between a header and its following list
    // (## @groot/core\n\n- item), but Oxfmt (Prettier-compatible) collapses it
    // (## @groot/core\n- item). Excluding them avoids a format-check failure on
    // every "chore: version packages" merge — the release workflow commits the
    // raw changeset output with VITE_GIT_HOOKS=0, so the pre-commit formatter
    // never gets a chance to normalize them.
    ignorePatterns: ["**/CHANGELOG.md"],
    semi: true,
    singleQuote: false,
  },

  // Test configuration - client tests only
  // Server tests run from vitest.config.server.ts
  test: {
    include: ["../../tests/{client,client-app}/**/*.test.{ts,tsx}"],
    exclude: ["src/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    setupFiles: ["../../tests/client/setup.ts"],
    alias: aliases,
    // Worker threads beat the default forks pool on this jsdom suite without
    // changing isolation. vmThreads is faster still, but `window.top` is not
    // configurable there, so the consent frame test cannot spy on it.
    pool: "threads",
  },
});
