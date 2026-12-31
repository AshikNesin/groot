import { existsSync } from "node:fs";
import { builtinModules } from "node:module";
import { fileURLToPath } from "node:url";
import { isChildProject } from "../check-changesets.mjs";

/**
 * Oxlint does not merge two overrides that set the same rule on one file: the
 * later override replaces the earlier. So the generator gives every file
 * exactly one `no-restricted-imports` entry, holding every import row that
 * applies to it.
 */

type Scope = "**" | `${string}/**`;

type ImportRestriction = {
  patterns?: { group?: string[]; regex?: string; importNames?: string[]; message: string }[];
  paths?: { name: string; importNames?: string[]; message: string }[];
};

type BoundaryRule = {
  /** The AGENTS.md rule table id this entry enforces. Two entries may share one. */
  id: string;
  except?: string[];
  enabled: boolean;
  /** Applies only when the app has a Workers entry. */
  workersOnly?: boolean;
} & (
  | { kind: "import"; scope: Scope; restrict: ImportRestriction }
  | {
      kind: "plugin";
      scope: string;
      rule: `repo/${string}`;
      options?: Record<string, string>;
      /** A child project gets a warning, which fails nothing, until its own code has moved. */
      warnInChild?: boolean;
    }
);

const R2_ALLOWED = ["async_hooks", "buffer"];
const bareBuiltins = [
  ...new Set(builtinModules.filter((m) => !m.startsWith("node:")).map((m) => m.split("/")[0])),
].filter((m) => !R2_ALLOWED.includes(m));

const WORKER_ENTRY = "apps/web/src/server/entry.worker.ts";

/** The files that run only on Node: exempt from R2 and R7, and R2 stops other code importing them. */
const NODE_FILES = [
  "packages/ai/src/node.ts",
  "packages/core/src/database/node.ts",
  "packages/core/src/storage/node.ts",
  "apps/web/src/server/db/node.ts",
  "apps/web/src/server/entry.node.ts",
];

const DRIZZLE_DRIVERS = [
  "better-sqlite3",
  "bun-sqlite",
  "d1",
  "durable-sqlite",
  "libsql",
  "node-sqlite",
  "sqlite-proxy",
].join("|");

const JS_EXTENSION = "(\\.[cm]?[jt]sx?)?";

const R2_MESSAGE = `R2: this code also runs on Cloudflare Workers or in the browser (AGENTS.md). Use Web APIs (crypto.subtle, fetch, TextEncoder), or move Node-only code to one of ${NODE_FILES.join(", ")} and pass it in from the Node entry.`;
const RUNTIME_NEUTRAL: ImportRestriction = {
  patterns: [
    {
      group: ["node:*", "node:*/**", ...R2_ALLOWED.map((m) => `!node:${m}`)],
      message: R2_MESSAGE,
    },
    { regex: `^(${bareBuiltins.join("|")})(/|$)`, message: R2_MESSAGE },
    { regex: `(^|/)(entry\\.)?node${JS_EXTENSION}$`, message: R2_MESSAGE },
  ],
};

const DRIVER_SPECIFIER = `^(better-sqlite3|node:sqlite|@libsql/.*|drizzle-orm/(${DRIZZLE_DRIVERS}))(/|$)`;
const DRIVER_MESSAGE =
  "R8a: open no second database driver. Import `db` from @groot/core/database; bootstrap() sets it.";
const DRIVER_HOMES = [
  "packages/core/src/database/node.ts",
  "packages/core/src/database/d1.ts",
  "apps/web/src/server/db/**",
  // Workers: the D1 binding only exists per request, so the entry opens it.
  WORKER_ENTRY,
  "tests/**",
];

const BOUNDARY_RULES: BoundaryRule[] = [
  {
    id: "R1",
    kind: "import",
    scope: "packages/**",
    enabled: true,
    restrict: {
      patterns: [
        {
          regex: "(^|/)apps/|^@/|^@groot/web(/|$)",
          message:
            "R1: packages never import from apps/ (AGENTS.md). Move the code into a package, or have the app pass it in.",
        },
      ],
    },
  },
  {
    id: "R2",
    kind: "import",
    scope: "packages/**",
    except: NODE_FILES,
    enabled: true,
    restrict: RUNTIME_NEUTRAL,
  },
  {
    id: "R2",
    kind: "import",
    scope: "apps/web/src/server/**",
    except: NODE_FILES,
    enabled: true,
    workersOnly: true,
    restrict: RUNTIME_NEUTRAL,
  },
  {
    id: "R3",
    kind: "plugin",
    scope: "**",
    rule: "repo/no-raw-env",
    except: [
      "packages/core/src/env.ts",
      "scripts/**",
      "tests/**",
      ".agents/**",
      ".claude/**",
      ".groot/**",
      "**/*.config.ts",
      "**/*.config.*.ts",
      // Loads .env and hands process.env to bootstrap().
      "apps/web/src/server/entry.node.ts",
    ],
    enabled: true,
  },
  {
    id: "R4",
    kind: "import",
    scope: "**",
    enabled: true,
    restrict: {
      paths: ["@groot/shell/lib/utils", "@groot/shell/lib/utils.ts"].map((name) => ({
        name,
        importNames: ["cn"],
        message:
          "R4: import cn from @groot/ui/lib/utils, its one source. `pnpm exec tsx scripts/codemods/cn-import-path.ts` rewrites every old import.",
      })),
    },
  },
  {
    id: "R5a",
    kind: "import",
    scope: "**",
    except: ["packages/ui/**"],
    enabled: true,
    restrict: {
      patterns: [
        {
          regex:
            "^@groot/ui(/(breadcrumb|index)(\\.tsx?)?)?$|(^|/)ui/src(/(breadcrumb|index)(\\.tsx?)?)?$",
          importNames: ["BreadcrumbItem", "BreadcrumbSeparator"],
          message:
            'R5a: render breadcrumbs with <Breadcrumbs page="Current">{links}</Breadcrumbs> from @groot/ui/breadcrumb, which places the list items and separators.',
        },
      ],
    },
  },
  {
    id: "R10",
    kind: "import",
    scope: "**",
    except: ["packages/ui/**"],
    enabled: true,
    restrict: {
      patterns: [
        {
          regex: "^(radix-ui|@radix-ui/.*|@base-ui/react|@base-ui/react/.*|cmdk)$",
          message:
            "R10: UI primitives are imported only inside packages/ui (ADR 0005). Use the @groot/ui component, or add one there first.",
        },
      ],
    },
  },
  {
    id: "R12",
    kind: "import",
    scope: "**",
    // Its deprecated storage hooks return a mutation; each toasts every failure.
    except: ["packages/shell/src/pages/storage/hooks/useStorage.ts"],
    enabled: true,
    restrict: {
      paths: [
        {
          name: "@tanstack/react-query",
          importNames: ["useMutation", "MutationObserver"],
          message:
            "R12: a raw React Query mutation shows the person nothing when it fails. Run the action through `useAction` from `@groot/shell/lib/feedback`, which toasts the failure and invalidates the query keys you name.",
        },
      ],
    },
  },
  {
    id: "R16",
    kind: "import",
    scope: "**",
    // Wraps useQuery in a result whose data only QueryView can read.
    except: ["packages/shell/src/lib/query-view.tsx"],
    enabled: true,
    restrict: {
      paths: [
        {
          name: "@tanstack/react-query",
          importNames: [
            "useQuery",
            "useQueries",
            "useInfiniteQuery",
            "useSuspenseQuery",
            "useSuspenseQueries",
            "useSuspenseInfiniteQuery",
            "QueryObserver",
            "QueriesObserver",
            "InfiniteQueryObserver",
          ],
          message:
            "R16: a page that reads a raw React Query result can show a failed or loading request as an empty list. Load the data with `usePageQuery` and show it with `<QueryView>`, both from `@groot/shell/lib/query-view`.",
        },
      ],
    },
  },
  {
    id: "R14",
    kind: "plugin",
    scope: "**",
    rule: "repo/web-neutral-imports",
    options: {
      regex: `^zod$|(^@groot/core|/packages/core/src)/contract${JS_EXTENSION}$|(\\.schema|/wire-types)${JS_EXTENSION}$`,
      message:
        "R14: the browser bundles *.schema, wire-types and contract modules, so they import only zod, @groot/core/contract and each other. Move server code to the slice's service or routes, or import just the type with `import type`.",
    },
    except: ["tests/**"],
    enabled: true,
  },
  {
    id: "R17",
    kind: "plugin",
    scope: "**",
    rule: "repo/no-raw-api-client",
    // The one caller, which takes the path and the types from a contract.
    except: ["packages/shell/src/lib/contract-client.ts", "tests/**"],
    enabled: true,
    // Drop this in the next major of the root package, so the rule is an error there too.
    warnInChild: true,
  },
  {
    id: "R5b",
    kind: "plugin",
    scope: "**/*.tsx",
    rule: "repo/no-nested-breadcrumb-separator",
    enabled: true,
  },
  {
    id: "R5c",
    kind: "plugin",
    scope: "**/*.tsx",
    rule: "repo/breadcrumbs-children",
    enabled: true,
  },
  {
    id: "R7",
    kind: "plugin",
    scope: "packages/**",
    rule: "repo/no-package-transaction",
    except: NODE_FILES,
    enabled: true,
  },
  {
    id: "R7",
    kind: "plugin",
    scope: "apps/web/src/server/**",
    rule: "repo/no-package-transaction",
    except: NODE_FILES,
    enabled: true,
    workersOnly: true,
  },
  {
    id: "R8a",
    kind: "import",
    scope: "**",
    except: DRIVER_HOMES,
    enabled: true,
    restrict: { patterns: [{ regex: DRIVER_SPECIFIER, message: DRIVER_MESSAGE }] },
  },
  {
    id: "R8a",
    kind: "plugin",
    scope: "**",
    rule: "repo/no-restricted-require",
    options: { regex: DRIVER_SPECIFIER, message: DRIVER_MESSAGE },
    except: DRIVER_HOMES,
    enabled: true,
  },
  {
    id: "R8b",
    kind: "import",
    scope: "**",
    except: [
      "packages/core/src/bootstrap.ts",
      // Reads core.db through a namespace import, which the rule can't tell from a setDb import.
      "apps/web/src/server/db/index.ts",
    ],
    enabled: true,
    restrict: {
      patterns: [
        {
          regex: `(^|/)database${JS_EXTENSION}(/index${JS_EXTENSION})?$`,
          importNames: ["setDb"],
          message: "R8b: only bootstrap() calls setDb. Import `db` from @groot/core/database.",
        },
      ],
    },
  },
  {
    id: "R9",
    kind: "plugin",
    scope: "**",
    rule: "repo/no-session-invalid",
    except: [
      // The guard. `sessionInvalid` is module-private there, but the code is
      // public in ErrorCode, so a hand-built error elsewhere still needs this rule.
      "packages/core/src/session/index.ts",
      // Defines the code.
      "packages/core/src/errors/index.ts",
      // The client, which signs the owner out on the code.
      "packages/shell/src/lib/api.ts",
      "scripts/lint/repo-plugin.mjs",
      "tests/**",
    ],
    enabled: true,
  },
  {
    id: "R11",
    kind: "plugin",
    scope: "**",
    rule: "repo/no-manual-date-ops",
    except: [
      "scripts/**",
      "tests/**",
      ".agents/**",
      ".claude/**",
      ".groot/**",
      "**/*.config.ts",
      "**/*.config.*.ts",
    ],
    enabled: true,
  },
  {
    id: "R13",
    kind: "import",
    scope: "**",
    // The kit owns the deprecated functions, and its tests cover them.
    except: ["packages/jobs/**", "tests/**"],
    enabled: true,
    restrict: {
      patterns: [
        {
          regex: `(^@groot/jobs|(^|/)jobs/src)/server(/(index|queue|worker))?${JS_EXTENSION}$`,
          importNames: ["addJob", "scheduleJob", "registerJobHandler"],
          message:
            "R13: a job queued by name can be misspelt, and its payload is never checked. Define it with `defineJob(name, schema, handler)` from @groot/jobs/server, list it in the `jobs` of its feature, and queue it with its own `enqueue()` or `schedule()`.",
        },
      ],
    },
  },
  {
    id: "R18",
    kind: "plugin",
    scope: "apps/web/src/server/**",
    rule: "repo/no-hand-mounted-route",
    enabled: true,
    // As for R17: an error there too from the next major of the root package.
    warnInChild: true,
  },
  {
    id: "R19",
    kind: "import",
    scope: "**",
    enabled: true,
    restrict: {
      patterns: [
        {
          // By package name, or by a relative path that crosses into another package's src.
          regex: `(^@groot/|/src/).*\\.internal${JS_EXTENSION}$`,
          message:
            "R19: a *.internal module is private to its package, so its names can change without a major. Reach it by a relative path from inside that package, or import the public module that re-exports what you need.",
        },
      ],
    },
  },
  {
    id: "R15",
    kind: "plugin",
    scope: "**",
    rule: "repo/no-read-then-write",
    except: ["scripts/**", "tests/**"],
    enabled: true,
  },
];

/** The AGENTS.md rule ids the enabled rules enforce. */
export const enforcedRuleIds = new Set(BOUNDARY_RULES.filter((r) => r.enabled).map((r) => r.id));

const covers = (glob: string, zone: string) =>
  glob === "**" || glob === zone || (glob.endsWith("/**") && zone.startsWith(glob.slice(0, -2)));

const depth = (zone: string) => (zone === "**" ? 0 : zone.replace(/\/\*\*$/, "").split("/").length);

type Override = {
  files: string[];
  excludeFiles?: string[];
  jsPlugins?: string[];
  rules: Record<string, unknown>;
};

/** An app without a Workers entry runs only on Node, so R2 and R7 skip its server code. */
const hasWorkerEntry = existsSync(new URL(`../../${WORKER_ENTRY}`, import.meta.url));
const inChildProject = isChildProject(fileURLToPath(new URL("../..", import.meta.url)));

export function boundaryOverrides(
  pluginPath: string,
  onWorkers = hasWorkerEntry,
  inChild = inChildProject,
): Override[] {
  const enabled = BOUNDARY_RULES.filter((r) => r.enabled && (onWorkers || !r.workersOnly));
  const importRules = enabled.filter((r) => r.kind === "import");
  const zones = [...new Set(importRules.flatMap((r) => [r.scope, ...(r.except ?? [])]))];
  for (const zone of zones) {
    if (zone.replace(/^\*\*$|\/\*\*$/, "").includes("*")) {
      throw new Error(`Import boundary zone "${zone}" must be "**", "<dir>/**" or a file path.`);
    }
  }

  const importOverrides = zones
    .toSorted((a, b) => depth(a) - depth(b))
    .map((zone): Override => {
      const applying = importRules.filter(
        (r) => covers(r.scope, zone) && !r.except?.some((e) => covers(e, zone)),
      );
      const patterns = applying.flatMap((r) => r.restrict.patterns ?? []);
      const paths = applying.flatMap((r) => r.restrict.paths ?? []);
      return {
        files: [zone],
        rules: {
          "no-restricted-imports": applying.length
            ? ["error", { ...(patterns.length && { patterns }), ...(paths.length && { paths }) }]
            : "off",
        },
      };
    });

  const pluginOverrides = enabled
    .filter((r) => r.kind === "plugin")
    .map((r): Override => {
      const severity = inChild && r.warnInChild ? "warn" : "error";
      return {
        files: [r.scope],
        ...(r.except && { excludeFiles: r.except }),
        jsPlugins: [pluginPath],
        rules: { [r.rule]: r.options ? [severity, r.options] : severity },
      };
    });

  return [...importOverrides, ...pluginOverrides];
}
