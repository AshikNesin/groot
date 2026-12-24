import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vite-plus/test";

const repoRoot = process.cwd();

const FIXTURES: Record<string, { statement: string; rules: string[] }> = {
  "drizzle-delete-fail.ts": {
    statement: "db.delete(users).where(eq(users.id, id));",
    rules: ["typescript(no-floating-promises)"],
  },
  "async-call-fail.ts": {
    statement: "remove(id);",
    rules: ["typescript(no-floating-promises)"],
  },
  "async-callback-fail.ts": {
    statement: "[id].forEach(async (each) => { await remove(each); });",
    rules: ["typescript(no-misused-promises)"],
  },
  "awaited-pass.ts": {
    statement: "await db.delete(users).where(eq(users.id, id));",
    rules: [],
  },
};

const source = (statement: string) => `
import { eq } from "drizzle-orm";
import { db, users } from "@groot/core/database";
export async function remove(id: number) {
  await db.delete(users).where(eq(users.id, id));
}
export async function run(id: number) {
  await remove(id);
  ${statement}
}
`;

type Diagnostic = { filename: string; code: string };

let dir: string;
let diagnostics: Diagnostic[];

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "lint-promises-"));
  // Computed, so tsc does not pull vite.config.ts into the server program.
  const { default: config } = await import(path.join(repoRoot, "vite.config.ts"));
  const { options, rules } = config.lint;
  const contents = {
    "package.json": "{}",
    "lint.json": JSON.stringify({ options, rules }),
    "tsconfig.json": JSON.stringify({
      extends: path.join(repoRoot, "tsconfig.json"),
      compilerOptions: { rootDir: "/" },
      include: ["*.ts"],
    }),
    ...Object.fromEntries(
      Object.entries(FIXTURES).map(([file, { statement }]) => [file, source(statement)]),
    ),
  };
  for (const [file, text] of Object.entries(contents)) writeFileSync(path.join(dir, file), text);
  symlinkSync(path.join(repoRoot, "node_modules"), path.join(dir, "node_modules"));

  // The files by name: given ".", the linter walks the linked node_modules.
  const run = spawnSync(
    path.join(repoRoot, "node_modules/.bin/vp"),
    ["lint", "-c", "lint.json", "--format", "json", ...Object.keys(FIXTURES)],
    { cwd: dir, encoding: "utf8" },
  );
  ({ diagnostics } = JSON.parse(run.stdout) as { diagnostics: Diagnostic[] });
}, 60_000);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

it.each(Object.entries(FIXTURES))("%s", (file, { rules }) => {
  expect(diagnostics.filter((d) => d.filename === file).map((d) => d.code)).toEqual(rules);
});
