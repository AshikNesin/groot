#!/usr/bin/env tsx
/**
 * Fails when `isServerRoute` (Node) and `assets.run_worker_first` in
 * wrangler.jsonc (Workers) disagree about which paths the app answers. A path
 * in only one of them gets the client's index.html on the other runtime.
 *
 * Both files belong to the app and never sync, so a child project's gate
 * compares the child's own two. A child without one of them has nothing to
 * compare and passes.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
// TypeScript 7 (the native compiler) ships no classic JS API; the TS 6 package
// keeps it for AST scripts like this one.
import ts from "@typescript/typescript6";
import { isChildProject } from "./check-changesets.mjs";

const ROUTES = "apps/web/src/server/static-assets.ts";
const APP_CONFIG = "apps/web/src/server/config.ts";
const WRANGLER = "wrangler.jsonc";
/** workerd's own path for firing the cron handler under `wrangler dev --test-scheduled`. */
const WORKERD_ONLY = "/__scheduled";

const parse = (file: string, source: string) =>
  ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);

function find<T extends ts.Node>(node: ts.Node, test: (n: ts.Node) => n is T): T | undefined {
  return test(node) ? node : ts.forEachChild(node, (child) => find(child, test));
}

/**
 * `mcp.path` as the app config sets it, which is what the server passes to
 * `isServerRoute`: a string literal, or the code when it is anything else.
 */
function configuredMcpPath(appConfig: string): { path?: string; unreadable?: string } {
  const named =
    (name: string) =>
    (n: ts.Node): n is ts.PropertyAssignment | ts.ShorthandPropertyAssignment =>
      (ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n)) &&
      (ts.isStringLiteralLike(n.name) ? n.name.text : n.name.getText()) === name;
  const mcp = find(parse(APP_CONFIG, appConfig), named("mcp"));
  if (!mcp) return {};
  if (!ts.isPropertyAssignment(mcp) || !ts.isObjectLiteralExpression(mcp.initializer)) {
    return { unreadable: mcp.getText() };
  }
  const { properties } = mcp.initializer;
  const value = properties.find(named("path")) ?? properties.find(ts.isSpreadAssignment);
  if (!value) return {};
  if (ts.isPropertyAssignment(value) && ts.isStringLiteralLike(value.initializer)) {
    return { path: value.initializer.text };
  }
  return { unreadable: value.getText() };
}

/**
 * The paths `isServerRoute` matches, as `run_worker_first` globs, and any
 * condition no glob can express. Undefined when the source has no such function.
 */
function serverRoutes(source: string, mcpPath: string | undefined) {
  const fn = find(
    parse(ROUTES, source),
    (n): n is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(n) && n.name?.text === "isServerRoute",
  );
  if (!fn?.body) return undefined;
  const mcpParam = fn.parameters[1];
  const literal = (node: ts.Node | undefined): string | undefined => {
    if (!node) return undefined;
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isIdentifier(node) && node.text === mcpParam?.name.getText()) {
      return mcpPath ?? literal(mcpParam.initializer);
    }
    return undefined;
  };

  const routes: string[] = [];
  const unreadable: string[] = [];
  const read = (node: ts.Expression): void => {
    if (ts.isParenthesizedExpression(node)) return read(node.expression);
    if (ts.isBinaryExpression(node)) {
      const operator = node.operatorToken.kind;
      if (operator === ts.SyntaxKind.BarBarToken) {
        read(node.left);
        return read(node.right);
      }
      const exact = literal(node.right);
      if (operator === ts.SyntaxKind.EqualsEqualsEqualsToken && exact) {
        routes.push(exact);
        return;
      }
    }
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "startsWith"
    ) {
      const prefix = literal(node.arguments[0]);
      if (prefix) {
        routes.push(`${prefix}*`);
        return;
      }
    }
    unreadable.push(node.getText());
  };
  for (const statement of fn.body.statements) {
    if (ts.isReturnStatement(statement) && statement.expression) read(statement.expression);
    else if (!ts.isVariableStatement(statement)) unreadable.push(statement.getText());
  }
  return { routes, unreadable };
}

/** The paths that reach the Worker, or undefined when every request does. */
function workerFirstPaths(wrangler: string): string[] | undefined {
  const { config, error } = ts.parseConfigFileTextToJson(WRANGLER, wrangler);
  if (error) throw new Error(ts.flattenDiagnosticMessageText(error.messageText, "\n"));
  if (!config.assets) return undefined;
  const listed: boolean | string[] = config.assets.run_worker_first ?? [];
  if (typeof listed === "boolean") return listed ? undefined : [];
  if (listed.includes("/*")) return undefined;
  return listed.filter((glob) => !glob.startsWith("!") && glob !== WORKERD_ONLY);
}

const covers = (glob: string, route: string) =>
  glob === route || (glob.endsWith("*") && route.startsWith(glob.slice(0, -1)));

/** Undefined when there is no `isServerRoute` or no wrangler.jsonc to compare. */
export function serverRouteProblems(files: {
  routes: string;
  wrangler: string;
  appConfig: string;
}): string[] | undefined {
  const mcp = configuredMcpPath(files.appConfig);
  const server = serverRoutes(files.routes, mcp.path);
  if (!server || !files.wrangler) return undefined;
  const worker = workerFirstPaths(files.wrangler);
  if (!worker) return [];
  if (mcp.unreadable) {
    return [
      `${APP_CONFIG} sets the MCP path with \`${mcp.unreadable}\`, which this check cannot read. Write it as a string literal, \`mcp: { path: "/x" }\`, so it can be compared with ${WRANGLER}.`,
    ];
  }
  return [
    ...server.unreadable.map(
      (code) =>
        `isServerRoute in ${ROUTES} has \`${code}\`, which ${WRANGLER} cannot mirror. Write each path as \`path === "/x"\` or \`path.startsWith("/x/")\`, joined with \`||\`.`,
    ),
    ...server.routes
      .filter((route) => !worker.some((glob) => covers(glob, route)))
      .map(
        (route) =>
          `isServerRoute in ${ROUTES} sends ${route} to the app, but on Workers the client answers it. Add "${route}" to assets.run_worker_first in ${WRANGLER}.`,
      ),
    ...worker
      .filter((glob) => !server.routes.some((route) => covers(route, glob)))
      .map(
        (glob) =>
          `${WRANGLER} sends ${glob} to the Worker (assets.run_worker_first), but on Node the client answers it. Add ${glob} to isServerRoute in ${ROUTES}.`,
      ),
  ];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const read = (file: string) => {
    const absolute = path.join(root, file);
    return existsSync(absolute) ? readFileSync(absolute, "utf8") : "";
  };
  const problems = serverRouteProblems({
    routes: read(ROUTES),
    wrangler: read(WRANGLER),
    appConfig: read(APP_CONFIG),
  });
  if (!problems) {
    console.log(`server routes: no isServerRoute function in ${ROUTES}, or no ${WRANGLER}`);
    process.exit(isChildProject(root) ? 0 : 1);
  }
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exit(1);
  console.log(`server routes: isServerRoute and ${WRANGLER} send the same paths to the app`);
}
