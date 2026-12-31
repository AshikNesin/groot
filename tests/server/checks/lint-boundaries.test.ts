import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { boundaryOverrides } from "../../../scripts/lint/boundaries";

const repoRoot = process.cwd();
const vitePlus = createRequire(path.join(repoRoot, "package.json")).resolve(
  "vite-plus/package.json",
);
const oxlint = path.join(
  path.dirname(createRequire(vitePlus).resolve("oxlint/package.json")),
  "bin",
  "oxlint",
);

const SHELL_CN = 'import { cn } from "@groot/shell/lib/utils";';

const NESTED_SEPARATOR = `
import { BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@groot/ui/breadcrumb";
export const Crumbs = ({ name }: { name: string }) => (
  <BreadcrumbList>
    <BreadcrumbItem>
      <BreadcrumbSeparator />
      <BreadcrumbPage>{name}</BreadcrumbPage>
    </BreadcrumbItem>
  </BreadcrumbList>
);
`;

const MAPPED_NESTED_SEPARATOR = `
import { BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@groot/ui/breadcrumb";
export const Crumbs = ({ names }: { names: string[] }) => (
  <BreadcrumbList>
    {names.map((name) => (
      <BreadcrumbItem key={name}>
        <BreadcrumbSeparator />
        <BreadcrumbPage>{name}</BreadcrumbPage>
      </BreadcrumbItem>
    ))}
  </BreadcrumbList>
);
`;

const SIBLING_SEPARATOR = `
import { BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@groot/ui/breadcrumb";
export const Crumbs = ({ name }: { name: string }) => (
  <BreadcrumbList>
    <BreadcrumbItem>Home</BreadcrumbItem>
    <BreadcrumbSeparator />
    <BreadcrumbItem>
      <BreadcrumbPage>{name}</BreadcrumbPage>
    </BreadcrumbItem>
  </BreadcrumbList>
);
`;

const LI_IN_BREADCRUMBS = `
import { Breadcrumbs } from "@groot/ui/breadcrumb";
export const Crumbs = () => (
  <Breadcrumbs page="B">
    <li>
      <a href="/a">A</a>
    </li>
  </Breadcrumbs>
);
`;

const MAPPED_LI_IN_BREADCRUMBS = `
import { Breadcrumbs } from "@groot/ui/breadcrumb";
export const Crumbs = ({ names }: { names: string[] }) => (
  <Breadcrumbs page="Here">
    <>
      {names.map((name) => (
        <li key={name}>
          <a href={name}>{name}</a>
        </li>
      ))}
    </>
  </Breadcrumbs>
);
`;

const BUTTONS_IN_BREADCRUMBS = `
import { Breadcrumbs } from "@groot/ui/breadcrumb";
export const Crumbs = ({ names, go }: { names: string[]; go: (n: string) => void }) => (
  <Breadcrumbs page={names.at(-1)}>
    <a href="/">Root</a>
    {names.slice(0, -1).map((name) => (
      <button key={name} type="button" onClick={() => go(name)}>
        {name}
      </button>
    ))}
  </Breadcrumbs>
);
`;

type Fixture = { source: string; rules: string[]; mentions?: string };

const FIXTURES: Record<string, Fixture> = {
  "packages/shell/src/r1-fail.ts": {
    source: 'export { db } from "../../../apps/web/src/server/db";\n',
    rules: ["R1"],
    mentions: "have the app pass it in",
  },
  "packages/jobs/src/r1-alias-fail.ts": {
    source: 'export { api } from "@/lib/api";\n',
    rules: ["R1"],
  },
  "apps/web/src/client/r19-fail.ts": {
    source: 'export { scrub } from "@groot/core/logger/scrub.internal";\n',
    rules: ["R19"],
    mentions: "import the public module that re-exports",
  },
  "packages/shell/src/r19-own-package-fail.ts": {
    source: 'export { Card } from "@groot/shell/components/card.internal";\n',
    rules: ["R19"],
  },
  "packages/jobs/src/r19-relative-fail.ts": {
    source: 'export { scrub } from "../../core/src/logger/scrub.internal.ts";\n',
    rules: ["R19"],
  },
  "tests/server/r19-test-fail.ts": {
    source: 'export { scrub } from "@groot/core/logger/scrub.internal";\n',
    rules: ["R19"],
  },
  "packages/core/src/logger/r19-pass.ts": {
    source:
      'export { scrub } from "./scrub.internal";\nexport { deep } from "../mcp/deep.internal";\n',
    rules: [],
  },
  "packages/core/src/r19-public-pass.ts": {
    source: 'export { internal } from "@groot/core/internal";\n',
    rules: [],
  },
  "packages/shell/src/r1-pass.ts": {
    source: 'export { cn } from "@groot/ui/lib/utils";\n',
    rules: [],
  },
  "apps/web/src/server/r1-app-pass.ts": {
    source: 'export { db } from "./db";\n',
    rules: [],
  },
  "packages/core/src/auth/r2-fail.ts": {
    source: 'export { readFileSync } from "node:fs";\n',
    rules: ["R2"],
    mentions: "Use Web APIs",
  },
  "packages/core/src/auth/r2-bare-fail.ts": {
    source: 'export { join } from "path";\n',
    rules: ["R2"],
  },
  "packages/core/src/auth/r2-subpath-fail.ts": {
    source: 'import { readFile } from "node:fs/promises";\nexport const x = readFile;\n',
    rules: ["R2"],
  },
  "packages/core/src/auth/r2-subpath-reexport-fail.ts": {
    source: 'export { join } from "node:path/posix";\n',
    rules: ["R2"],
  },
  "packages/jobs/src/server/r2-jobs-fail.ts": {
    source: 'export { readFileSync } from "node:fs";\n',
    rules: ["R2"],
  },
  "apps/web/src/server/api/todo/r2-feature-fail.ts": {
    source: 'export { readFileSync } from "node:fs";\n',
    rules: ["R2"],
    mentions: "Cloudflare Workers",
  },
  "apps/web/src/server/mcp/r2-dynamic-fail.ts": {
    source: 'export const load = () => import("node:child_process");\n',
    rules: ["R2"],
  },
  "apps/web/src/server/api/todo/r2-node-db-fail.ts": {
    source: 'export { nodeDb } from "@groot/core/database/node";\n',
    rules: ["R2"],
  },
  "apps/web/src/server/api/todo/r2-node-file-fail.ts": {
    source: 'export { openDatabase } from "../../db/node";\n',
    rules: ["R2"],
  },
  "apps/web/src/server/db/node.ts": {
    source:
      'export { readFileSync } from "node:fs";\nexport { nodeDb } from "@groot/core/database/node";\n',
    rules: [],
  },
  "packages/core/src/auth/r2-allowed-pass.ts": {
    source:
      'export { AsyncLocalStorage } from "node:async_hooks";\nexport { Buffer } from "node:buffer";\n',
    rules: [],
  },
  "packages/core/src/database/node.ts": {
    source: 'export { readFileSync } from "node:fs";\n',
    rules: [],
  },
  "packages/core/src/auth/r2-file-gets-r1.ts": {
    source: 'export { db } from "../../../../apps/web/src/server/db";\n',
    rules: ["R1"],
  },
  "packages/core/src/storage/node.ts": {
    source: 'export { db } from "../../../../apps/web/src/server/db";\n',
    rules: ["R1"],
  },
  "apps/web/src/server/api/todo/r3-default-param-fail.ts": {
    source:
      "type Env = Readonly<Record<string, string | undefined>>;\nexport function appUrl(env: Env = process.env) {\n  return env.APP_URL;\n}\n",
    rules: ["R3"],
    mentions: "@groot/core/env",
  },
  "apps/web/src/server/r3-global-fail.ts": {
    source: "export const url = globalThis.process.env.APP_URL;\n",
    rules: ["R3"],
  },
  "packages/jobs/src/r3-destructure-fail.ts": {
    source: "const { env } = process;\nexport const url = env.APP_URL;\n",
    rules: ["R3"],
    mentions: "add the key to that schema",
  },
  "packages/jobs/src/r3-computed-fail.ts": {
    source: 'export const url = process["env"].APP_URL;\n',
    rules: ["R3"],
  },
  "packages/jobs/src/r3-import-fail.ts": {
    source: 'import { env } from "node:process";\nexport const url = env.APP_URL;\n',
    rules: ["R2", "R3"],
  },
  "apps/web/src/server/r3-pass.ts": {
    source:
      'import { env as core } from "@groot/core/env";\nconst options = { env: {} };\nconst { env } = options;\nexport const url = core.ORIGIN ?? env;\n',
    rules: [],
  },
  "apps/web/src/server/entry.node.ts": {
    source: 'export const isProduction = process.env.NODE_ENV === "production";\n',
    rules: [],
  },
  "tests/server/r3-test-pass.ts": {
    source: 'process.env.NODE_ENV = "test";\n',
    rules: [],
  },
  "vitest.config.server.ts": {
    source: "delete process.env.OPENAI_API_KEY;\n",
    rules: [],
  },
  "apps/web/src/client/r4-fail.tsx": {
    source: `${SHELL_CN}\nexport const x = cn("a");\n`,
    rules: ["R4"],
    mentions: "@groot/ui/lib/utils",
  },
  "apps/web/src/client/r4-reexport-fail.ts": {
    source: 'export { cn } from "@groot/shell/lib/utils";\n',
    rules: ["R4"],
  },
  "apps/web/src/client/r4-ts-suffix-fail.tsx": {
    source: 'import { cn } from "@groot/shell/lib/utils.ts";\nexport const x = cn("a");\n',
    rules: ["R4"],
  },
  "packages/core/src/auth/r4-and-r2-fail.ts": {
    source: `${SHELL_CN}\nexport { readFileSync } from "node:fs";\nexport const x = cn("a");\n`,
    rules: ["R2", "R4"],
  },
  "apps/web/src/client/r4-pass.tsx": {
    source:
      'import { cn } from "@groot/ui/lib/utils";\nimport { formatBytes } from "@groot/shell/lib/utils";\nexport const x = cn(formatBytes(1));\n',
    rules: [],
  },
  "apps/web/src/client/r5a-separator-fail.tsx": {
    source:
      'import { BreadcrumbSeparator } from "@groot/ui/breadcrumb";\nexport const S = BreadcrumbSeparator;\n',
    rules: ["R5a"],
    mentions: "<Breadcrumbs",
  },
  "packages/jobs/src/client/r5a-barrel-item-fail.tsx": {
    source: 'import { BreadcrumbItem } from "@groot/ui";\nexport const I = BreadcrumbItem;\n',
    rules: ["R5a"],
  },
  "apps/web/src/client/r5a-pass.tsx": {
    source:
      'import { Link } from "react-router-dom";\nimport { Breadcrumbs } from "@groot/ui/breadcrumb";\nexport const C = () => (\n  <Breadcrumbs page="Job">\n    <Link to="/jobs">Jobs</Link>\n  </Breadcrumbs>\n);\n',
    rules: [],
  },
  "apps/web/src/client/r5a-tsx-suffix-fail.tsx": {
    source:
      'import { BreadcrumbSeparator } from "@groot/ui/breadcrumb.tsx";\nexport const S = BreadcrumbSeparator;\n',
    rules: ["R5a"],
  },
  "apps/web/src/client/r5a-index-fail.tsx": {
    source: 'import { BreadcrumbItem } from "@groot/ui/index";\nexport const I = BreadcrumbItem;\n',
    rules: ["R5a"],
  },
  "packages/shell/src/pages/r5a-relative-fail.tsx": {
    source:
      'import { BreadcrumbSeparator } from "../../../ui/src/breadcrumb";\nexport const S = BreadcrumbSeparator;\n',
    rules: ["R5a"],
  },
  "apps/web/src/client/r5c-li-fail.tsx": {
    source: LI_IN_BREADCRUMBS,
    rules: ["R5c"],
    mentions: "Pass the link or button itself",
  },
  "packages/shell/src/r5c-mapped-li-fail.tsx": { source: MAPPED_LI_IN_BREADCRUMBS, rules: ["R5c"] },
  "packages/shell/src/r5c-pass.tsx": { source: BUTTONS_IN_BREADCRUMBS, rules: [] },
  "apps/web/src/client/r5b-fail.tsx": {
    source: NESTED_SEPARATOR,
    rules: ["R5a", "R5a", "R5b"],
    mentions: "Make it a sibling of the items",
  },
  "packages/shell/src/r5b-mapped-fail.tsx": {
    source: MAPPED_NESTED_SEPARATOR,
    rules: ["R5a", "R5a", "R5b"],
  },
  "packages/ui/src/r5b-pass.tsx": { source: SIBLING_SEPARATOR, rules: [] },
  "packages/core/src/auth/r7-fail.ts": {
    source:
      'import { db } from "../database";\nexport const run = () => db.transaction((tx) => tx);\n',
    rules: ["R7"],
    mentions: "compare-and-set",
  },
  "packages/jobs/src/server/r7-computed-fail.ts": {
    source: 'export const run = (db: any) => db["transaction"](() => 1);\n',
    rules: ["R7"],
  },
  "packages/core/src/auth/r7-alias-fail.ts": {
    source:
      'import { db as appDb } from "@groot/core/database";\nconst handle = appDb;\nexport const run = () => handle.transaction(() => 1);\n',
    rules: ["R7"],
  },
  "packages/core/src/auth/r7-typed-fail.ts": {
    source:
      'import type { Database } from "../database";\nexport const run = (database: Database) => database.transaction(() => 1);\n',
    rules: ["R7"],
  },
  "packages/jobs/src/server/r7-typeof-fail.ts": {
    source:
      'import { db } from "@groot/core/database";\nexport const run = (handle: typeof db) => handle.transaction(() => 1);\n',
    rules: ["R7"],
  },
  "packages/jobs/src/server/r7-member-fail.ts": {
    source:
      "export const run = (ctx: { db: { transaction(f: () => void): void } }) => ctx.db.transaction(() => {});\n",
    rules: ["R7"],
  },
  "packages/core/src/auth/r7-getter-fail.ts": {
    source:
      'import { db } from "../database";\nconst getDb = () => db;\nexport const run = () => getDb().transaction(() => 1);\n',
    rules: ["R7"],
  },
  "packages/jobs/src/server/r7-getter-local-fail.ts": {
    source:
      'import { getDb } from "@groot/core/database";\nexport const run = () => {\n  const handle = getDb();\n  return handle.transaction(() => 1);\n};\n',
    rules: ["R7"],
  },
  "packages/core/src/auth/r7-assigned-fail.ts": {
    source:
      'import { db } from "../database";\nexport const run = () => {\n  let handle;\n  handle = db;\n  return handle.transaction(() => 1);\n};\n',
    rules: ["R7"],
  },
  "packages/jobs/src/server/r7-destructured-fail.ts": {
    source:
      "export const run = (deps: { db: any }) => {\n  const { db: handle } = deps;\n  return handle.transaction(() => 1);\n};\n",
    rules: ["R7"],
  },
  "packages/ui/src/r7-indexeddb-pass.ts": {
    source:
      'const getDatabase = (): IDBDatabase => indexedDB.open("app").result;\nexport const read = () => getDatabase().transaction("store");\nexport const viaLocal = () => {\n  const handle = getDatabase();\n  return handle.transaction("store");\n};\n',
    rules: [],
  },
  "packages/core/src/auth/r7-getter-function-fail.ts": {
    source:
      'import { db } from "../database";\nfunction database() {\n  return db;\n}\nexport const run = () => database().transaction(() => 1);\n',
    rules: ["R7"],
  },
  "packages/jobs/src/r7-other-call-pass.ts": {
    source:
      'import { openStore } from "./store";\nexport const run = () => openStore().transaction(() => 1);\n',
    rules: [],
  },
  "packages/jobs/src/r7-other-receiver-pass.ts": {
    source:
      "type Store = { transaction<T>(f: () => T): T };\nexport const run = (store: Store) => store.transaction(() => 1);\n",
    rules: [],
  },
  "apps/web/src/server/api/todo/r7-feature-fail.ts": {
    source:
      'import { db } from "@groot/core/database";\nexport const run = () => db.transaction(() => 1);\n',
    rules: ["R7"],
    mentions: "nodeDb()",
  },
  // These four narrow or widen `db` to a type that has transaction(), so they compile.
  "apps/web/src/server/api/todo/r7-typeof-guard-fail.ts": {
    source:
      'import { db } from "@groot/core/database";\nexport const run = () => {\n  if (typeof db.transaction === "function") db.transaction(() => 1);\n};\n',
    rules: ["R7"],
  },
  "packages/jobs/src/server/r7-is-guard-fail.ts": {
    source:
      'import { is } from "drizzle-orm";\nimport { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";\nimport { db } from "@groot/core/database";\nexport const run = () => {\n  if (is(db, BaseSQLiteDatabase)) db.transaction(() => 1);\n};\n',
    rules: ["R7"],
  },
  "apps/web/src/server/mcp/r7-instanceof-guard-fail.ts": {
    source:
      'import { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";\nimport { db } from "@groot/core/database";\nexport const run = () => {\n  if (db instanceof BaseSQLiteDatabase) db.transaction(() => 1);\n};\n',
    rules: ["R7"],
  },
  "apps/web/src/server/api/todo/r7-any-fail.ts": {
    source: "export const run = (db: any) => db.transaction(() => 1);\n",
    rules: ["R7"],
  },
  "apps/web/src/server/r8a-fail.ts": {
    source: 'import Database from "better-sqlite3";\nexport const d = new Database(":memory:");\n',
    rules: ["R8a"],
    mentions: "bootstrap() sets it",
  },
  "packages/jobs/src/server/r8a-drizzle-fail.ts": {
    source: 'export { drizzle } from "drizzle-orm/better-sqlite3";\n',
    rules: ["R8a"],
  },
  "apps/web/src/server/r8a-node-sqlite-fail.ts": {
    source: 'export { DatabaseSync } from "node:sqlite";\n',
    rules: ["R2", "R8a"],
  },
  "apps/web/src/server/entry.worker.ts": {
    source: 'export { drizzle } from "drizzle-orm/d1";\n',
    rules: [],
  },
  "packages/core/src/database/d1.ts": {
    source: 'export { drizzle } from "drizzle-orm/d1";\n',
    rules: [],
  },
  "apps/web/src/server/api/r8a-d1-fail.ts": {
    source: 'export { drizzle } from "drizzle-orm/d1";\n',
    rules: ["R8a"],
  },
  "apps/web/src/server/db/r8a-pass.ts": {
    source: 'export { drizzle } from "drizzle-orm/better-sqlite3";\n',
    rules: [],
  },
  "apps/web/src/server/r8b-fail.ts": {
    source: 'import { setDb } from "@groot/core/database";\nexport const s = setDb;\n',
    rules: ["R8b"],
    mentions: "only bootstrap() calls setDb",
  },
  "packages/core/src/auth/r8b-relative-fail.ts": {
    source: 'export { setDb } from "../database";\n',
    rules: ["R8b"],
  },
  "packages/core/src/bootstrap.ts": {
    source: 'import { setDb } from "./database";\nexport const s = setDb;\n',
    rules: [],
  },
  "apps/web/src/server/r8a-require-fail.ts": {
    source: 'const Database = require("better-sqlite3");\nexport const d = Database;\n',
    rules: ["R8a"],
  },
  "apps/web/src/server/r8a-dynamic-fail.ts": {
    source: 'export const load = () => import("drizzle-orm/better-sqlite3");\n',
    rules: ["R8a"],
  },
  "apps/web/src/server/db/r8a-require-pass.ts": {
    source: 'const Database = require("better-sqlite3");\nexport const d = Database;\n',
    rules: [],
  },
  "packages/core/src/auth/r8b-index-js-fail.ts": {
    source: 'export { setDb } from "../database/index.js";\n',
    rules: ["R8b"],
  },
  "apps/web/src/server/db/r8b-fail.ts": {
    source: 'import { setDb } from "@groot/core/database";\nexport const s = setDb;\n',
    rules: ["R8b"],
  },
  "apps/web/src/server/db/index.ts": {
    source: 'import * as core from "@groot/core/database";\nexport const d = core.db;\n',
    rules: [],
  },
  "apps/web/src/server/api/todo/r14-table-fail.schema.ts": {
    source:
      'import { defineContract } from "@groot/core/contract";\nimport { todos } from "../../db/schema";\nexport const c = defineContract("/x", {});\nexport const name = todos.title.name;\n',
    rules: ["R14"],
    mentions: "import type",
  },
  "packages/core/src/auth/r14-reexport-fail.schema.ts": {
    source:
      'import { defineContract } from "../contract";\nexport { authenticate } from "./auth.service";\nexport const c = defineContract("/x", {});\n',
    rules: ["R14"],
  },
  "packages/core/src/auth/r14-pass.schema.ts": {
    source:
      'import { z } from "zod";\nimport { defineContract } from "../contract";\nimport type { User } from "../database/schema";\nimport { loginSchema } from "./auth.schema";\nexport type { User };\nexport const c = defineContract("/x", {});\nexport const s = z.array(loginSchema);\n',
    rules: [],
  },
  // A contract may import any *.schema module, so each one is held to the rule.
  "apps/web/src/server/api/todo/r14-imported-by-a-contract-fail.schema.ts": {
    source: 'import { todos } from "../../db/schema";\nexport const name = todos.title.name;\n',
    rules: ["R14"],
  },
  "packages/jobs/src/server/r14-fail/wire-types.ts": {
    source: 'export * from "../schema";\n',
    rules: ["R14"],
  },
  "apps/web/src/server/api/todo/r14-dynamic-import-fail.schema.ts": {
    source: 'export const table = () => import("../../db/schema");\n',
    rules: ["R14"],
  },
  "apps/web/src/server/api/todo/r14-namespace-fail.ts": {
    source:
      'import * as k from "@groot/core/contract";\nimport { todos } from "../../db/schema";\nexport const c = k.defineContract("/x", {});\nexport const name = todos.title.name;\n',
    rules: ["R14"],
  },
  "apps/web/src/server/api/todo/r14-other-contract-fail.schema.ts": {
    source: 'export { sign } from "./contract";\n',
    rules: ["R14"],
  },
  "apps/web/src/server/api/todo/r14-not-neutral-pass.ts": {
    source:
      'export { todos } from "../../db/schema";\nexport { todoSchema } from "./todo.schema";\n',
    rules: [],
  },
  "apps/web/src/server/api/todo/r9-fail.ts": {
    source:
      'import { sessionInvalid } from "@groot/core/utils/jwt.utils";\nexport const refuse = () => {\n  throw sessionInvalid("Wrong password");\n};\n',
    rules: ["R9", "R9"],
    mentions: "throw a plain Boom.unauthorized",
  },
  "packages/core/src/auth/r9-relative-fail.ts": {
    source: 'export { sessionInvalid } from "../utils/jwt.utils.js";\n',
    rules: ["R9"],
  },
  "packages/core/src/auth/r9-dynamic-import-fail.ts": {
    source:
      'export const refuse = async () => {\n  const jwt = await import("../utils/jwt.utils");\n  throw jwt.sessionInvalid("Wrong passkey");\n};\n',
    rules: ["R9"],
  },
  "apps/web/src/server/api/todo/r9-hand-built-fail.ts": {
    source:
      'import Boom from "@hapi/boom";\nimport { ErrorCode } from "@groot/core/errors";\nexport const refuse = () => {\n  throw Boom.unauthorized("Wrong password", undefined, ErrorCode.SESSION_INVALID.code);\n};\n',
    rules: ["R9"],
    mentions: "sets the SESSION_INVALID code",
  },
  "apps/web/src/server/api/todo/r9-literal-fail.ts": {
    source:
      'import Boom from "@hapi/boom";\nexport const refuse = () => {\n  throw Boom.unauthorized("Wrong password", undefined, "SESSION_INVALID");\n};\n',
    rules: ["R9"],
  },
  "apps/web/src/server/api/todo/r9-template-fail.ts": {
    source:
      'import Boom from "@hapi/boom";\nexport const refuse = () => {\n  throw Boom.unauthorized("Wrong password", undefined, `SESSION_INVALID`);\n};\n',
    rules: ["R9"],
  },
  "apps/web/src/server/api/todo/r9-concat-fail.ts": {
    source:
      'import Boom from "@hapi/boom";\nexport const refuse = () => {\n  throw Boom.unauthorized("Wrong password", undefined, "SESSION_" + "INVALID");\n};\n',
    rules: ["R9"],
    mentions: "throw a plain Boom.unauthorized",
  },
  "apps/web/src/server/api/todo/r9-template-piece-fail.ts": {
    source:
      'import Boom from "@hapi/boom";\nexport const refuse = () => {\n  throw Boom.unauthorized("Wrong password", undefined, `SESSION_${"INVALID"}`);\n};\n',
    rules: ["R9"],
  },
  "apps/web/src/server/api/todo/r9-const-piece-fail.ts": {
    source:
      'import Boom from "@hapi/boom";\nconst PREFIX = "SESSION_";\nexport const refuse = () => {\n  throw Boom.unauthorized("Wrong password", undefined, `${PREFIX}INVALID`);\n};\n',
    rules: ["R9"],
  },
  "packages/core/src/auth/r9-name-pieces-fail.ts": {
    source:
      'import * as jwt from "../utils/jwt.utils";\nexport const refuse = () => {\n  throw jwt["session" + "Invalid"]("Wrong passkey");\n};\n',
    rules: ["R9"],
  },
  "apps/web/src/server/api/todo/r9-pieces-pass.ts": {
    source:
      'const PREFIX = "SESSION_";\nexport const code = `${PREFIX}EXPIRED`;\nexport const label = (name: string) => "SESSION_" + name;\n',
    rules: [],
  },
  "apps/web/src/server/api/todo/r9-shadowed-pass.ts": {
    source:
      'export const a = () => {\n  const kind = "INVALID";\n  return kind;\n};\nexport const b = (kind: string) => "SESSION_" + kind;\n',
    rules: [],
  },
  "apps/web/src/server/api/todo/r9-shadowed-const-pass.ts": {
    source:
      'const A = "SESSION";\nexport const top = A;\nexport const code = () => {\n  const A = "OTHER";\n  return A + "_INVALID";\n};\n',
    rules: [],
  },
  "packages/core/src/session/index.ts": {
    source:
      'import Boom from "@hapi/boom";\nimport { ErrorCode } from "../errors";\nconst sessionInvalid = (m: string) => Boom.unauthorized(m, undefined, ErrorCode.SESSION_INVALID.code);\nexport const guard = () => {\n  throw sessionInvalid("No token provided");\n};\n',
    rules: [],
  },
  // The guard's old homes are no longer exempt.
  "packages/core/src/middlewares/jwt-auth.middleware.ts": {
    source:
      'import Boom from "@hapi/boom";\nexport const refuse = () => {\n  throw Boom.unauthorized("No token", undefined, "SESSION_INVALID");\n};\n',
    rules: ["R9"],
  },
  "packages/core/src/utils/jwt.utils.ts": {
    source:
      'import Boom from "@hapi/boom";\nimport { ErrorCode } from "../errors";\nexport const sessionInvalid = (m: string) => Boom.unauthorized(m, undefined, ErrorCode.SESSION_INVALID.code);\n',
    rules: ["R9", "R9"],
  },
  "apps/web/src/server/r9-pass.ts": {
    source:
      'import { requireSession, startSession } from "@groot/core/session";\nexport const g = [requireSession, startSession];\n',
    rules: [],
  },
  "apps/web/src/server/r8b-pass.ts": {
    source: 'import { db } from "@groot/core/database";\nexport const d = db;\n',
    rules: [],
  },
  "apps/web/src/server/api/todo/r13-add-job-fail.ts": {
    source:
      'import { addJob } from "@groot/jobs/server";\nexport const queue = () => addJob("todo-clenup", { dayToKeep: "many" });\n',
    rules: ["R13"],
    mentions: "defineJob(name, schema, handler)",
  },
  "apps/web/src/server/api/todo/r13-subpath-fail.ts": {
    source:
      'export { scheduleJob } from "@groot/jobs/server/queue";\nexport { registerJobHandler } from "@groot/jobs/server/worker";\n',
    rules: ["R13", "R13"],
  },
  "scripts/r13-namespace-fail.ts": {
    source:
      'import * as queue from "../packages/jobs/src/server/queue";\nexport const add = queue.addJob;\n',
    rules: ["R13"],
  },
  "apps/web/src/server/api/todo/r13-pass.ts": {
    source:
      'import { defineJob, registerJobs, retryJob } from "@groot/jobs/server";\nexport const jobs = [defineJob, registerJobs, retryJob];\n',
    rules: [],
  },
  // How the app was wired before `defineFeature`: nothing said that /reports was public.
  "apps/web/src/server/r18-routes-fail.ts": {
    source:
      'import { createApp } from "@groot/core/app";\nimport reports from "./reports.routes";\nexport function createWebApp(options = {}) {\n  return createApp({\n    ...options,\n    routes(app) {\n      app.route("/api/v1/reports", reports);\n    },\n  });\n}\n',
    rules: ["R18"],
    mentions: "defineFeature({ name, access, base, routes })",
  },
  "apps/web/src/server/r18-app-fail.ts": {
    source:
      'import { createApp } from "@groot/core/app";\nimport { startWebApp } from "./app";\nexport const app = startWebApp({});\napp.get("/report", (c) => c.text("all of it")).post("/report", (c) => c.text("sent"));\nlet later;\nlater ??= createApp();\nlater.route("/reports", app);\n',
    rules: ["R18", "R18", "R18"],
  },
  // Each spells `routes` in a way that is not a plain key of the call.
  "apps/web/src/server/r18-indirect-options-fail.ts": {
    source: `import { createApp } from "@groot/core/app";
const routes = (app) => app.get("/report", (c) => c.text("all of it"));
const named = { routes };
const spread = { routes };
const cast = { routes };
export const apps = [
  createApp(named),
  createApp({ ...spread }),
  createApp({ ...(cast as object) } as never),
  createApp({ "routes": routes }),
  createApp({ ["routes"]: routes }),
];
`,
    rules: Array.from({ length: 5 }, () => "R18"),
  },
  "apps/web/src/server/r18-indirect-app-fail.ts": {
    source: `import * as core from "@groot/core/app";
import { createApp as make } from "@groot/core/app";
import type { Hono } from "hono";
const answer = (c) => c.text("all of it");
make().get("/report", answer);
core.createApp().get("/report", answer);
make({ routes: () => {} });
const alias = make;
alias().get("/report", answer);
const app = make();
const same = app;
same.get("/report", answer);
(app as Hono).get("/report", answer);
app!.get("/report", answer);
(answer ? app : same).get("/report", answer);
export const mountLater = () => later.get("/report", answer);
const later = make();
`,
    rules: Array.from({ length: 9 }, () => "R18"),
  },
  // Only an entry may answer every other path, because it serves the client.
  "apps/web/src/server/r18-star-fail.ts": {
    source:
      'import { createApp } from "@groot/core/app";\nexport const app = createApp();\napp.get("*", (c) => c.text("all of it"));\napp.use("/*", (c) => c.text("all of it"));\n',
    rules: ["R18", "R18"],
  },
  "apps/web/src/server/r18-pass.ts": {
    source: `import { Hono } from "hono";
import { createApp, type CreateAppOptions } from "@groot/core/app";
import { defineFeature } from "@groot/core/feature";
const routes = new Hono().get("/", (c) => c.text("answered"));
const reports = defineFeature({ name: "reports", access: "admin", base: "/reports", routes });
const limits = { bodyLimitBytes: 1024 };
export const createWebApp = (options: Omit<CreateAppOptions, "routes"> = {}) =>
  createApp({ ...limits, ...options, features: [reports] });
export const answer = () => createWebApp().request("/reports");
`,
    rules: [],
  },
  "apps/web/src/server/entry.r18-pass.ts": {
    source:
      'import { startWebApp } from "./app";\nconst app = startWebApp({});\napp.use("/*", (c, next) => next());\napp.get("*", (c) => c.html("the client"));\nexport default app;\n',
    rules: [],
  },
  "apps/web/src/server/entry.r18-fail.ts": {
    source:
      'import { startWebApp } from "./app";\nconst app = startWebApp({});\napp.get("/report", (c) => c.text("all of it"));\nexport default app;\n',
    rules: ["R18"],
  },
  "apps/web/src/server/r11-setter-fail.ts": {
    source:
      "export const tomorrow = () => {\n  const d = new Date();\n  d.setDate(d.getDate() + 1);\n  return d;\n};\n",
    rules: ["R11", "R11"],
    mentions: "use `dayjs`",
  },
  "packages/core/src/r11-utc-setter-fail.ts": {
    source:
      "export const midnight = (d: Date) => {\n  d.setUTCHours(0, 0, 0, 0);\n  return d;\n};\n",
    rules: ["R11"],
  },
  "packages/core/src/r11-computed-setter-fail.ts": {
    source: 'export const shift = (d: Date) => d["setMinutes"](30);\n',
    rules: ["R11"],
  },
  "packages/core/src/r11-getter-fail.ts": {
    source: "export const yearOf = (d: Date) => d.getUTCFullYear();\n",
    rules: ["R11"],
  },
  "packages/jobs/src/server/r11-date-arithmetic-fail.ts": {
    source: "export const later = (ms: number) => new Date(Date.now() + ms);\n",
    rules: ["R11"],
    mentions: "use `dayjs`",
  },
  "packages/jobs/src/server/r11-gettime-arithmetic-fail.ts": {
    source:
      "export const cutoff = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000);\n",
    rules: ["R11"],
  },
  "packages/core/src/r11-multi-arg-date-fail.ts": {
    source: "export const epoch = new Date(2026, 0, 1);\n",
    rules: ["R11"],
  },
  "packages/core/src/r11-date-utc-fail.ts": {
    source: "export const epochMs = Date.UTC(2026, 0, 1);\n",
    rules: ["R11"],
  },
  "packages/core/src/r11-pass.ts": {
    source:
      "export const now = () => new Date();\nexport const iso = () => new Date().toISOString();\nexport const fromTs = (ts: number) => new Date(ts);\nexport const elapsed = (start: number) => Date.now() - start;\nexport const compare = (a: Date, b: Date) => a.getTime() - b.getTime();\n",
    rules: [],
  },
  "tests/server/r11-test-pass.ts": {
    source: "export const d = new Date(Date.now() + 1000);\n",
    rules: [],
  },
  "apps/web/src/client/pages/r12-fail.ts": {
    source:
      'import { useMutation } from "@tanstack/react-query";\nexport const useSave = () => useMutation({ mutationFn: () => fetch("/save") });\n',
    rules: ["R12"],
    mentions: "`useAction` from `@groot/shell/lib/feedback`",
  },
  "packages/jobs/src/client/r12-namespace-fail.ts": {
    source:
      'import * as query from "@tanstack/react-query";\nexport const useSave = () => query.useMutation({});\n',
    rules: ["R12", "R16"],
  },
  "packages/shell/src/pages/r12-reexport-fail.ts": {
    source: 'export { useMutation as useWrite } from "@tanstack/react-query";\n',
    rules: ["R12"],
  },
  "apps/web/src/client/pages/r12-observer-fail.ts": {
    source:
      'import { MutationObserver, QueryClient } from "@tanstack/react-query";\nexport const save = new MutationObserver(new QueryClient(), {});\n',
    rules: ["R12"],
  },
  "packages/ui/src/r12-dom-observer-pass.ts": {
    source: "export const observer = new MutationObserver(() => {});\n",
    rules: [],
  },
  "packages/shell/src/pages/storage/hooks/useStorage.ts": {
    source:
      'import { useMutation } from "@tanstack/react-query";\nexport const useStorageMutation = useMutation;\n',
    rules: [],
  },
  "packages/jobs/src/client/r12-pass.ts": {
    source:
      'import { useIsFetching, useQueryClient } from "@tanstack/react-query";\nexport const hooks = [useIsFetching, useQueryClient];\n',
    rules: [],
  },
  // The Storage page's hook as it was before afee3b2, when a failed listing read "No files found".
  "packages/shell/src/pages/r16-fail.ts": {
    source:
      'import { useQuery } from "@tanstack/react-query";\nexport function useFiles() {\n  const listing = useQuery({ queryKey: ["files"], queryFn: () => fetch("/files") });\n  return { files: listing.data ?? [], isLoading: listing.isLoading };\n}\n',
    rules: ["R16"],
    mentions: "`<QueryView>`",
  },
  "apps/web/src/client/pages/r16-observer-fail.ts": {
    source:
      'import { QueryClient, QueryObserver } from "@tanstack/react-query";\nexport const files = new QueryObserver(new QueryClient(), { queryKey: ["files"] });\n',
    rules: ["R16"],
  },
  "packages/jobs/src/client/r12-r16-fail.ts": {
    source:
      'import { useInfiniteQuery, useMutation } from "@tanstack/react-query";\nexport const hooks = [useInfiniteQuery, useMutation];\n',
    rules: ["R12", "R16"],
  },
  "packages/shell/src/lib/query-view.tsx": {
    source:
      'import { useQuery } from "@tanstack/react-query";\nexport const usePageQuery = useQuery;\n',
    rules: [],
  },
  // The todos hook as it was before its contract (#211).
  "apps/web/src/client/pages/r17-fail.ts": {
    source:
      'import { apiClient } from "@groot/shell/lib/api";\nexport const listTodos = () => apiClient.get<string[]>("/todos");\n',
    rules: ["R17"],
    mentions: "`contractClient(contract)`",
  },
  "apps/web/src/client/pages/r17-indirect-fail.ts": {
    source: `
import { apiClient as http } from "@groot/shell/lib/api.ts";
import * as shell from "@groot/shell/lib/api";
export { apiClient } from "@groot/shell/lib/api";
const { post } = http;
const client = http;
export const calls = [post, client, http["request"], shell.apiClient.postForm];
`,
    rules: ["R17", "R17", "R17", "R17", "R17"],
  },
  "apps/web/src/client/pages/r17-namespace-fail.ts": {
    source: `
import * as api from "@groot/shell/lib/api";
const { apiClient } = api;
const { ApiError, ...rest } = api;
const { ["apiClient"]: http } = api;
const alias = api;
export const passed = Object.values(api);
export { api };
export const calls = [apiClient, ApiError, rest, http, alias, api["apiClient"].get];
`,
    rules: ["R17", "R17", "R17", "R17", "R17", "R17", "R17"],
  },
  "apps/web/src/client/lib/r17-barrel-fail.ts": {
    source: `
import { apiClient } from "@groot/shell/lib/api";
export * from "@groot/shell/lib/api";
export * as api from "../../../../../packages/shell/src/lib/api.ts";
export { apiClient };
export default apiClient;
`,
    rules: ["R17", "R17", "R17", "R17"],
  },
  "apps/web/src/client/pages/r17-dynamic-fail.ts": {
    source: `
export const list = async () => (await import("@groot/shell/lib/api")).apiClient.get("/todos");
export const later = import(\`@groot/shell/lib/api\`);
`,
    rules: ["R17", "R17"],
  },
  "apps/web/src/client/pages/r17-string-name-fail.ts": {
    source: `
import { "apiClient" as http } from "@groot/shell/lib/api";
export { "apiClient" as client } from "@groot/shell/lib/api";
export const list = () => http.get("/todos");
`,
    rules: ["R17", "R17"],
  },
  "apps/web/src/client/pages/r17-dynamic-pass.ts": {
    source: `
export const load = (name: string) => [import(name), import(\`./pages/\${name}\`), import("./todos")];
`,
    rules: [],
  },
  // Only a module that imports the client is checked, so its own needs no exception.
  "packages/shell/src/lib/api.ts": {
    source:
      'class ApiClient {\n  get = (path: string) => fetch(path);\n}\nexport const apiClient = new ApiClient();\nexport const ping = () => apiClient.get("/health");\n',
    rules: [],
  },
  "packages/shell/src/pages/r17-relative-fail.ts": {
    source:
      'import { apiClient } from "../lib/api";\nexport const download = () => apiClient.getBlob("/files");\n',
    rules: ["R17"],
  },
  "packages/shell/src/store/r17-pass.ts": {
    source: `
import { ApiError, apiClient } from "@groot/shell/lib/api";
import * as shell from "@groot/shell/lib/api";
export const stop = [apiClient.onUnauthorized(() => {}), shell.apiClient.onUnauthorized(() => {})];
export const isRefused = (error: unknown) => error instanceof ApiError || error instanceof shell.NetworkError;
export const { NetworkError, "ApiError": Failure } = shell;
export type Failed = shell.ApiError;
export type Api = typeof shell;
export type Client = typeof apiClient;
`,
    rules: [],
  },
  "packages/shell/src/store/r17-type-pass.ts": {
    source: `
import type * as shell from "@groot/shell/lib/api";
import { type apiClient } from "@groot/shell/lib/api";
export type * from "@groot/shell/lib/api";
export type { apiClient as Client } from "@groot/shell/lib/api";
export type Clients = [typeof apiClient, shell.ApiError];
`,
    rules: [],
  },
  "packages/jobs/src/client/r17-other-client-pass.ts": {
    source:
      'import { apiClient } from "./api";\nexport const jobs = () => apiClient.get("/jobs");\n',
    rules: [],
  },
  "packages/shell/src/lib/contract-client.ts": {
    source:
      'import { apiClient } from "./api";\nexport const send = () => apiClient.request("GET", "/todos");\n',
    rules: [],
  },
  "tests/client/r17-pass.test.ts": {
    source:
      'import { apiClient } from "@groot/shell/lib/api";\nexport const list = () => apiClient.get("/todos");\n',
    rules: [],
  },
  // The passkey challenge as c1fdac9 rewrote it: two verifies could both see the key.
  "packages/core/src/passkey/r15-kv-fail.ts": {
    source: `
import { createNamespaceKv } from "../kv";
const challengeKv = createNamespaceKv("passkey:challenge");
export async function consumeChallenge(challenge: string): Promise<boolean> {
  const exists = await challengeKv.has(challenge);
  if (exists) await challengeKv.delete(challenge);
  return exists;
}
`,
    rules: ["R15"],
    mentions: "this key is read at line 5",
  },
  "apps/web/src/server/r15-kv-set-fail.ts": {
    source: `
import { kv } from "@groot/core/kv";
export const remember = async (key: string) => {
  const keys = (await kv.get<string[]>("_keys")) ?? [];
  await kv.set("_keys", [...keys, key]);
};
`,
    rules: ["R15"],
    mentions: "update(key, change)",
  },
  "apps/web/src/server/r15-kv-pass.ts": {
    source: `
import { kv } from "@groot/core/kv";
export const run = async (key: string, seen: Map<string, number>) => {
  if (seen.get(key)) seen.set(key, 0);
  const from = await kv.get(key);
  await kv.set(\`copy:\${key}\`, from);
  await kv.update<number>(key, (n) => (n ?? 0) + 1);
  return kv.take(key);
};
`,
    rules: [],
  },
  "packages/core/src/auth/r15-select-insert-fail.ts": {
    source: `
import { eq } from "drizzle-orm";
import { db, users } from "../database";
export async function create(email: string) {
  const [taken] = await db.select().from(users).where(eq(users.email, email));
  if (taken) throw new Error("taken");
  await db.insert(users).values({ email });
}
`,
    rules: ["R15"],
    mentions: "users is read at line 5",
  },
  "apps/web/src/server/api/todo/r15-helper-fail.ts": {
    source: `
import { and, eq } from "drizzle-orm";
import { db } from "@groot/core/database";
import { todos } from "../../db/schema";
async function findById(id: number, userId: number) {
  const [row] = await db.select().from(todos).where(and(eq(todos.id, id), eq(todos.userId, userId)));
  if (!row) throw new Error("not found");
  return row;
}
const nextPosition = () => db.select().from(todos).limit(1);
export async function complete(id: number) {
  await findById(id, 1);
  await db.update(todos).set({ completed: true }).where(eq(todos.id, id));
}
export async function removeOwn(id: number, userId: number) {
  await findById(id, userId);
  await db.delete(todos).where(and(eq(todos.id, id), eq(todos.userId, userId)));
}
export async function append(title: string) {
  await db.insert(todos).values({ title, position: (await nextPosition()).length });
}
export async function clearDone() {
  const rows = await db.select().from(todos);
  await Promise.all(rows.map((row) => db.delete(todos).where(eq(todos.id, row.id))));
}
`,
    rules: ["R15", "R15", "R15", "R15"],
  },
  "packages/jobs/src/server/r15-pass.ts": {
    source: `
import { and, eq, exists, ne } from "drizzle-orm";
import { db, jobs, kv } from "@groot/core/database";
const find = (id: string) => db.select().from(jobs).where(eq(jobs.id, id));
export async function cancel(id: string) {
  const [job] = await find(id);
  await db.update(jobs).set({ state: "cancelled" }).where(and(eq(jobs.id, id), eq(jobs.state, job.state)));
}
export async function add(id: string) {
  await find(id);
  await db.insert(jobs).values({ id }).onConflictDoNothing();
  await db.insert(kv).values({ key: id });
}
export async function remove(id: string) {
  const others = db.select().from(jobs).where(ne(jobs.id, id));
  const gone = await db.delete(jobs).where(and(eq(jobs.id, id), exists(others))).returning();
  if (gone.length === 0) await find(id);
}
export async function touch(id: string) {
  await db.update(jobs).set({ touched: true }).where(eq(jobs.id, id));
  return find(id);
}
`,
    rules: [],
  },
  // The increment is atomic, but two requests can both spend the last credit.
  "apps/web/src/server/r15-check-then-decrement-fail.ts": {
    source: `
import { eq, sql } from "drizzle-orm";
import { db, users } from "@groot/core/database";
export async function spend(id: number) {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  if (user.credits < 1) throw new Error("none left");
  await db.update(users).set({ credits: sql\`\${users.credits} - 1\` }).where(eq(users.id, id));
}
`,
    rules: ["R15"],
  },
  "apps/web/src/server/r15-literal-key-fail.ts": {
    source: `
import { eq } from "drizzle-orm";
import { db, settings } from "@groot/core/database";
export async function toggle() {
  const [row] = await db.select().from(settings).where(eq(settings.key, "theme"));
  await db.update(settings).set({ value: !row.value }).where(eq(settings.key, "theme"));
}
`,
    rules: ["R15"],
  },
  "apps/web/src/server/r15-state-column-pass.ts": {
    source: `
import { and, eq, inArray } from "drizzle-orm";
import { db, todos } from "@groot/core/database";
export async function clearCompleted() {
  const rows = await db.select().from(todos);
  await db.delete(todos).where(eq(todos.completed, true));
  await db.delete(todos).where(inArray(todos.state, ["done", "stale"]));
  return rows.length;
}
export async function close(id: number) {
  const [open] = await db.select().from(todos).where(and(eq(todos.id, id), eq(todos.state, "open")));
  await db.update(todos).set({ state: "done" }).where(and(eq(todos.id, id), eq(todos.state, "open")));
  return open;
}
`,
    rules: [],
  },
  "apps/web/src/server/r15-early-return-pass.ts": {
    source: `
import { eq } from "drizzle-orm";
import { db, todos } from "@groot/core/database";
export async function save(id: number, dryRun: boolean) {
  if (dryRun) {
    const [row] = await db.select().from(todos).where(eq(todos.id, id));
    return row;
  }
  await db.update(todos).set({ completed: true }).where(eq(todos.id, id));
}
`,
    rules: [],
  },
  "apps/web/src/server/r15-branch-fail.ts": {
    source: `
import { eq } from "drizzle-orm";
import { db, todos } from "@groot/core/database";
export async function save(id: number, check: boolean) {
  if (check) {
    const [row] = await db.select().from(todos).where(eq(todos.id, id));
    if (!row) throw new Error("missing");
  }
  await db.update(todos).set({ completed: true }).where(eq(todos.id, id));
}
`,
    rules: ["R15"],
  },
  "apps/web/src/server/r15-disabled-pass.ts": {
    source: `
import { eq } from "drizzle-orm";
import { db, todos } from "@groot/core/database";
export async function duplicate(id: number) {
  const [row] = await db.select().from(todos).where(eq(todos.id, id));
  // oxlint-disable-next-line repo/no-read-then-write -- the copy is a new row
  await db.insert(todos).values({ title: row.title });
}
`,
    rules: [],
  },
  "tests/server/r15-test-pass.ts": {
    source: `
import { db, users } from "@groot/core/database";
export const reset = async () => {
  await db.select().from(users);
  await db.delete(users);
};
`,
    rules: [],
  },
};

type Diagnostic = { filename: string; message: string; help?: string; severity: string };

function lint(
  fixtures: Record<string, { source: string }>,
  onWorkers?: boolean,
  inChild?: boolean,
) {
  const dir = mkdtempSync(path.join(tmpdir(), "lint-boundaries-"));
  try {
    const plugin = path.join(repoRoot, "scripts/lint/repo-plugin.mjs");
    const config = { overrides: boundaryOverrides(plugin, onWorkers, inChild) };
    writeFileSync(path.join(dir, "boundaries.json"), JSON.stringify(config));
    for (const [file, { source }] of Object.entries(fixtures)) {
      mkdirSync(path.join(dir, path.dirname(file)), { recursive: true });
      writeFileSync(path.join(dir, file), source);
    }
    const run = spawnSync(oxlint, ["-c", "boundaries.json", "--format", "json", "."], {
      cwd: dir,
      encoding: "utf8",
    });
    const { diagnostics } = JSON.parse(run.stdout) as { diagnostics: Diagnostic[] };
    const findings = new Map<string, string[]>();
    for (const d of diagnostics) {
      const text = `${d.severity}: ${d.message} ${d.help ?? ""}`;
      findings.set(d.filename, [...(findings.get(d.filename) ?? []), text]);
    }
    return findings;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

let findings: ReturnType<typeof lint>;

beforeAll(() => {
  findings = lint(FIXTURES, true);
}, 60_000);

describe("boundary lint rules", () => {
  it.each(Object.entries(FIXTURES))("%s", (file, { rules, mentions }) => {
    const texts = findings.get(file) ?? [];
    const fired = texts.map((t) => /\b(R\d+[a-z]?): /.exec(t)?.[1]).toSorted();
    expect(fired, texts.join("\n")).toEqual(rules);
    if (mentions) expect(texts.join("\n")).toContain(mentions);
  });

  it.each([
    ["a raw apiClient call", "R17", "apps/web/src/client/pages/r17-fail.ts"],
    ["a route mounted by hand", "R18", "apps/web/src/server/r18-routes-fail.ts"],
  ])("only warns about %s in a child project", (_, id, file) => {
    const severityIn = (inChild: boolean) =>
      lint({ [file]: FIXTURES[file] }, true, inChild)
        .get(file)
        ?.map((text) => new RegExp(`^(\\w+): .*\\b${id}: `).exec(text)?.[1]);
    expect(severityIn(false)).toEqual(["error"]);
    expect(severityIn(true)).toEqual(["warning"]);
  });

  describe("server code", () => {
    const source =
      'import "node:fs";\nimport { db } from "@groot/core/database";\nexport const run = () => db.transaction(() => 1);\n';
    const app = "apps/web/src/server/api/todo/both.ts";
    const kit = "packages/jobs/src/server/both.ts";
    const rulesByFile = (onWorkers?: boolean) =>
      Object.fromEntries(
        [...lint({ [app]: { source }, [kit]: { source } }, onWorkers)].map(([file, texts]) => [
          file,
          texts.map((t) => /\b(R\d+): /.exec(t)?.[1]).toSorted(),
        ]),
      );

    it("may use Node modules and transactions in an app with no Workers entry", () => {
      expect(rulesByFile(false)).toEqual({ [kit]: ["R2", "R7"] });
    });

    it("is covered by default when this repo has a Workers entry", () => {
      const covered = existsSync("apps/web/src/server/entry.worker.ts");
      expect(rulesByFile()).toEqual({
        [kit]: ["R2", "R7"],
        ...(covered && { [app]: ["R2", "R7"] }),
      });
    });
  });
});
