// The kit's public surface: every specifier a package's `exports` map resolves
// and the names each of those modules exports. It reads `packages/` under any
// root, so a gate can compare the working tree with another commit's files.

import fs from "node:fs";
import path from "node:path";
// TypeScript 7 (the native compiler) ships no classic JS API; the TS 6 package
// keeps it for AST scripts like this one.
import ts from "@typescript/typescript6";

const SOURCE = /\.tsx?$/;
const PRIVATE = /\.internal\.tsx?$/;

/**
 * A `*.internal.ts(x)` module belongs to the files beside it. No specifier
 * names it, so a later change can split, rename or delete it without a major.
 * Lint rule R19 stops an import of one from outside its package.
 */
export const isPrivateModule = (file: string) => PRIVATE.test(file);

export interface KitPackage {
  name: string;
  version: string;
  /** `packages/ui`, relative to the root. */
  dir: string;
  exports: Record<string, string>;
  /** Every file under `src`, written like an `exports` target: `./src/button.tsx`. */
  files: string[];
}

export interface KitExport {
  /** False for a name that exists only as a type, so a caller cannot run it. */
  value: boolean;
  deprecated: boolean;
}

/** `@groot/ui/button` to its exports. A stylesheet entrypoint has none. */
export type KitSurface = Map<string, Map<string, KitExport>>;

/** The `@groot/*` packages. A child project can keep its own beside them. */
export function kitPackages(root: string): KitPackage[] {
  return fs.readdirSync(path.join(root, "packages")).flatMap((directory) => {
    const dir = `packages/${directory}`;
    const manifest = path.join(root, dir, "package.json");
    if (!fs.existsSync(manifest)) return [];
    const { name, version, exports = {} } = JSON.parse(fs.readFileSync(manifest, "utf8"));
    if (!name?.startsWith("@groot/")) return [];
    for (const [key, target] of Object.entries(exports)) {
      if (typeof target !== "string") {
        throw new Error(`${dir}/package.json: exports entry "${key}" is not a file path`);
      }
    }
    const src = path.join(root, dir, "src");
    const files = fs
      .readdirSync(src, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.relative(src, path.join(entry.parentPath, entry.name)))
      .map((file) => `./src/${file.split(path.sep).join("/")}`)
      .sort();
    return [{ name, version, dir, exports, files }];
  });
}

/** Every specifier the `exports` map accepts, with the file it resolves to. */
function entrypoints({ name, exports, files }: KitPackage): Map<string, string> {
  const resolved = new Map<string, string>();
  const isPattern = (key: string) => key.includes("*");
  // The most specific key wins, so it is written last.
  const keys = Object.keys(exports).sort(
    (a, b) => Number(isPattern(b)) - Number(isPattern(a)) || a.length - b.length,
  );
  for (const key of keys) {
    const target = exports[key];
    if (!isPattern(key)) {
      if (files.includes(target)) resolved.set(name + key.slice(1), target);
      continue;
    }
    const [before, after] = target.split("*");
    for (const file of files) {
      if (isPrivateModule(file)) continue;
      if (!file.startsWith(before) || !file.endsWith(after)) continue;
      const star = file.slice(before.length, file.length - after.length);
      // "./src/*" is imported without the extension, and a folder by its index
      // file: @groot/shell/lib/api is lib/api.ts or lib/api/index.ts.
      const module = star.replace(SOURCE, "");
      const matches = after === "" ? [module, module.replace(/\/index$/, "")] : [star];
      for (const match of matches) resolved.set(name + key.slice(1).replace("*", match), file);
    }
  }
  return resolved;
}

/**
 * A program over the kit's own files alone. Only relative imports resolve, so
 * nothing outside `packages/` is parsed and no `node_modules` is needed.
 */
function kitProgram(root: string, packages: KitPackage[]): ts.Program {
  const options: ts.CompilerOptions = {
    noLib: true,
    types: [],
    jsx: ts.JsxEmit.Preserve,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  };
  const host = ts.createCompilerHost(options);
  host.resolveModuleNameLiterals = (literals, containingFile) =>
    literals.map(({ text }) =>
      text.startsWith(".")
        ? ts.resolveModuleName(text, containingFile, options, host)
        : { resolvedModule: undefined },
    );
  const rootNames = packages.flatMap(({ dir, files }) =>
    files.filter((file) => SOURCE.test(file)).map((file) => path.join(root, dir, file)),
  );
  return ts.createProgram({ rootNames, options, host });
}

function isDeprecated(checker: ts.TypeChecker, exported: ts.Symbol): boolean {
  let symbol: ts.Symbol | undefined = exported;
  while (symbol) {
    if (symbol.getJsDocTags(checker).some((tag) => tag.name === "deprecated")) return true;
    symbol =
      symbol.flags & ts.SymbolFlags.Alias ? checker.getImmediateAliasedSymbol(symbol) : undefined;
  }
  return false;
}

/** `export * from "vendor"` lines a module reaches. Their names are not known here. */
function externalStars(
  checker: ts.TypeChecker,
  source: ts.SourceFile,
  seen = new Set<ts.SourceFile>(),
): string[] {
  if (seen.has(source)) return [];
  seen.add(source);
  return source.statements.filter(ts.isExportDeclaration).flatMap((statement) => {
    if (statement.exportClause || !statement.moduleSpecifier) return [];
    const target = checker.getSymbolAtLocation(statement.moduleSpecifier)?.declarations?.[0];
    return target && ts.isSourceFile(target)
      ? externalStars(checker, target, seen)
      : [statement.getText(source).replace(/;$/, "")];
  });
}

function moduleExports(program: ts.Program, file: string): Map<string, KitExport> {
  const source = SOURCE.test(file) ? program.getSourceFile(file) : undefined;
  const checker = program.getTypeChecker();
  const module = source && checker.getSymbolAtLocation(source);
  const names = new Map<string, KitExport>();
  if (!module) return names;
  const namespace = checker.getTypeOfSymbol(module);
  for (const symbol of checker.getExportsOfModule(module)) {
    names.set(symbol.name, {
      value: checker.getPropertyOfType(namespace, symbol.name) !== undefined,
      deprecated: isDeprecated(checker, symbol),
    });
  }
  for (const star of externalStars(checker, source)) {
    names.set(star, { value: true, deprecated: false });
  }
  return names;
}

export function kitSurface(root: string): KitSurface {
  const packages = kitPackages(root);
  const program = kitProgram(root, packages);
  return new Map(
    packages.flatMap((pkg) =>
      [...entrypoints(pkg)].map(([specifier, file]): [string, Map<string, KitExport>] => [
        specifier,
        moduleExports(program, path.join(root, pkg.dir, file)),
      ]),
    ),
  );
}
