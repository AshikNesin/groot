#!/usr/bin/env tsx
/**
 * Typecheck coverage guard.
 *
 * A source file with no importers and no tsconfig include escapes every
 * checked project silently. This repo shipped that defect: 9e5602a claimed
 * to restore the @groot/ui tooltip barrel export but never did, and nothing
 * failed for 25 commits.
 *
 * The invariant: every .ts and .tsx file under apps/web/src and packages
 * must be a member of at least one program that CI typechecks (the root
 * tsconfig.json and apps/web/tsconfig.json). Membership is what tsc actually
 * compiles: include globs plus the import closure. A file matched by a
 * package tsconfig that no script or CI step runs does not count.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECKED_PROJECTS = ["tsconfig.json", "apps/web/tsconfig.json"];
const SOURCE_EXTENSION = /\.(ts|tsx)$/;

function toRepoRelative(absolutePath: string): string {
  return path.relative(repoRoot, absolutePath).split(path.sep).join("/");
}

/** Files the compiler actually loads for a project: include set + imports. */
function programFiles(configPath: string): Set<string> {
  const absolute = path.join(repoRoot, configPath);
  const read = ts.readConfigFile(absolute, ts.sys.readFile);
  if (read.error) {
    throw new Error(
      `${configPath}: ${ts.flattenDiagnosticMessageText(read.error.messageText, " ")}`,
    );
  }
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, path.dirname(absolute));
  if (parsed.errors.length > 0) {
    const messages = parsed.errors.map((error) =>
      ts.flattenDiagnosticMessageText(error.messageText, " "),
    );
    throw new Error(`${configPath}: ${messages.join("; ")}`);
  }
  const program = ts.createProgram({
    rootNames: parsed.fileNames,
    options: { ...parsed.options, noEmit: true, skipLibCheck: true },
    projectReferences: parsed.projectReferences,
  });
  return new Set(program.getSourceFiles().map((file) => toRepoRelative(file.fileName)));
}

function sourceRoots(): string[] {
  const packages = fs
    .readdirSync(path.join(repoRoot, "packages"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `packages/${entry.name}/src`)
    .filter((root) => fs.existsSync(path.join(repoRoot, root)));
  return ["apps/web/src", ...packages];
}

function listSourceFiles(): string[] {
  const files: string[] = [];
  for (const root of sourceRoots()) {
    const queue = [root];
    while (queue.length > 0) {
      const dir = queue.shift()!;
      for (const entry of fs.readdirSync(path.join(repoRoot, dir), { withFileTypes: true })) {
        const relative = `${dir}/${entry.name}`;
        if (entry.isDirectory()) queue.push(relative);
        else if (SOURCE_EXTENSION.test(entry.name)) files.push(relative);
      }
    }
  }
  return files.sort();
}

const checked = new Set<string>();
for (const project of CHECKED_PROJECTS) {
  for (const file of programFiles(project)) checked.add(file);
}

const sources = listSourceFiles();
const unowned = sources.filter((file) => !checked.has(file));

console.log(
  `${sources.length - unowned.length}/${sources.length} source files covered by ${CHECKED_PROJECTS.length} typecheck projects`,
);
if (unowned.length > 0) {
  for (const file of unowned) {
    console.error(`not covered by any checked typecheck project: ${file}`);
  }
  process.exit(1);
}
