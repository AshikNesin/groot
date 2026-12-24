import { basename, resolve } from "node:path";

const jsxName = (node) =>
  node.type === "JSXElement" && node.openingElement.name.type === "JSXIdentifier"
    ? node.openingElement.name.name
    : null;

const isProcess = (node) =>
  (node.type === "Identifier" && node.name === "process") ||
  (node.type === "MemberExpression" &&
    !node.computed &&
    node.object.type === "Identifier" &&
    node.object.name === "globalThis" &&
    node.property.name === "process");

const isEnvKey = (key, computed) =>
  computed
    ? key.type === "Literal" && key.value === "env"
    : key.type === "Identifier" && key.name === "env";

const LIST_PARTS = new Set(["li", "BreadcrumbItem", "BreadcrumbList", "BreadcrumbSeparator"]);

const renderedElements = (node) => {
  switch (node?.type) {
    case "JSXElement":
      return [node];
    case "JSXFragment":
      return node.children.flatMap(renderedElements);
    case "JSXExpressionContainer":
    case "ParenthesizedExpression":
      return renderedElements(node.expression);
    case "LogicalExpression":
      return renderedElements(node.right);
    case "ConditionalExpression":
      return [...renderedElements(node.consequent), ...renderedElements(node.alternate)];
    case "ArrayExpression":
      return node.elements.flatMap(renderedElements);
    case "CallExpression":
      return node.arguments.flatMap(renderedElements);
    case "ArrowFunctionExpression":
    case "FunctionExpression":
      return node.body.type === "BlockStatement"
        ? node.body.body.flatMap((s) =>
            s.type === "ReturnStatement" ? renderedElements(s.argument) : [],
          )
        : renderedElements(node.body);
    default:
      return [];
  }
};

const unparenthesized = (node) =>
  node.type === "ParenthesizedExpression" ? unparenthesized(node.expression) : node;

const CASTS = new Set([
  "ParenthesizedExpression",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
]);
const uncast = (node) => (CASTS.has(node.type) ? uncast(node.expression) : node);

const RAW_ENV_MESSAGE =
  "R3: read the validated env, not process.env. Read `env` from @groot/core/env (or the app's own validated env module), and add the key to that schema if it is missing. Packages take the env as a parameter from the app.";

const TRANSACTION_MESSAGE =
  "R7: no transactions in packages/ or server code, because D1 has none (AGENTS.md). Use one statement with RETURNING, a compare-and-set update (WHERE on the expected old value), or an idempotent retry. An app that runs only on Node, with no Workers entry, calls nodeDb() from @groot/core/database/node in apps/ and passes the tx in.";

// `db` and `tx` by name, plus anything imported from the database module or
// drizzle, typed with a type from there, or a function that returns one.
const DB_NAMES = ["db", "tx"];
const DATABASE_MODULE = /(^|\/)database(\/index)?(\.[cm]?[jt]s)?$|^drizzle-orm(\/|$)/;

const SESSION_INVALID_NAMES = new Set(["sessionInvalid", "SESSION_INVALID"]);
const SESSION_INVALID_MESSAGE =
  "R9: only the session guard (packages/core/src/session/index.ts) throws sessionInvalid() or sets the SESSION_INVALID code, because the client signs the owner out on it. For a wrong password, passkey or other credential failure, throw a plain Boom.unauthorized.";

const API_CLIENT_MODULE = /(^@groot\/shell|(^|\/)shell\/src)\/lib\/api(\.[cm]?[jt]s)?$/;
const API_CLIENT_MESSAGE =
  "R17: a call through `apiClient` states its path and its response type by hand, so the client and the server can drift apart (ADR 0007). Declare the endpoint in the slice's `defineContract()`, answer it with `contractRoutes()`, and call it with `contractClient(contract)` from @groot/shell/lib/contract-client. Only `apiClient.onUnauthorized` is used directly. Import anything else the module exports by its name.";

const APP_BUILDERS = new Set(["createApp", "createWebApp", "startWebApp"]);
const MOUNT_METHODS = new Set(
  "route mount use on all get post put patch delete options".split(" "),
);
const WRITES = new Set(["VariableDeclarator", "AssignmentExpression"]);
/** How an entry serves the client: after every route, for the paths that none of them has. */
const CLIENT_FALLBACK = new Set(["*", "/*"]);
const HAND_MOUNTED_MESSAGE =
  "R18: a route mounted on the app by hand gets no guard, so anyone may call it. Declare it with `defineFeature({ name, access, base, routes })` from @groot/core/feature, where `access` says who may, and list the feature in the app's `features` (docs/guides/development.md).";

const DATE_MUTATORS = new Set([
  "setFullYear",
  "setYear",
  "setMonth",
  "setDate",
  "setHours",
  "setMinutes",
  "setSeconds",
  "setMilliseconds",
  "setTime",
  "setUTCFullYear",
  "setUTCMonth",
  "setUTCDate",
  "setUTCHours",
  "setUTCMinutes",
  "setUTCSeconds",
  "setUTCMilliseconds",
]);

const DATE_PART_GETTERS = new Set([
  "getFullYear",
  "getYear",
  "getMonth",
  "getDate",
  "getDay",
  "getHours",
  "getMinutes",
  "getSeconds",
  "getMilliseconds",
  "getTimezoneOffset",
  "getUTCFullYear",
  "getUTCMonth",
  "getUTCDate",
  "getUTCDay",
  "getUTCHours",
  "getUTCMinutes",
  "getUTCSeconds",
  "getUTCMilliseconds",
]);

const isDateGlobal = (node) => {
  const target = unparenthesized(node);
  return (
    (target.type === "Identifier" && target.name === "Date") ||
    (target.type === "MemberExpression" &&
      !target.computed &&
      target.object.type === "Identifier" &&
      target.object.name === "globalThis" &&
      target.property.name === "Date")
  );
};

const memberName = (node) =>
  node.computed
    ? node.property.type === "Literal" && typeof node.property.value === "string"
      ? node.property.value
      : null
    : node.property.type === "Identifier"
      ? node.property.name
      : null;

const MANUAL_DATE_OPS_MESSAGE =
  "R11: use `dayjs` for date/time manipulation, arithmetic, and part extraction instead of manual Date mutators, part getters, Date.UTC(), or `new Date(...)` arithmetic. Simple timestamps (`Date.now()`, `new Date()`, `.toISOString()`) are allowed.";

const staticString = (node, lookup) => {
  switch (node.type) {
    case "Literal":
      return typeof node.value === "string" ? node.value : null;
    case "Identifier":
      return lookup(node);
    case "ParenthesizedExpression":
      return staticString(node.expression, lookup);
    case "BinaryExpression": {
      if (node.operator !== "+") return null;
      const left = staticString(node.left, lookup);
      const right = staticString(node.right, lookup);
      return left === null || right === null ? null : left + right;
    }
    case "TemplateLiteral": {
      let text = node.quasis[0].value.cooked;
      for (const [i, expression] of node.expressions.entries()) {
        const piece = staticString(expression, lookup);
        if (piece === null) return null;
        text += piece + node.quasis[i + 1].value.cooked;
      }
      return text;
    }
    default:
      return null;
  }
};

const MODULE_SCOPES = new Set(["module", "global"]);

const FUNCTIONS = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);

const ITERATORS = new Set(["map", "flatMap", "forEach"]);
const KV_MODULE = /(^|\/)kv(\/index)?(\.[cm]?[jt]s)?$/;
const KV_FACTORIES = new Set(["createKvStore", "createNamespaceKv"]);

const RACE_ESCAPE =
  "If the write does not depend on the read, put `// oxlint-disable-next-line repo/no-read-then-write -- <reason>` above it.";
const tableWriteMessage = (table, line) =>
  `R15: ${table} is read at line ${line}, and another request can change it before this write, so let the write decide. Put what the read checked in its WHERE, as in and(eq(id), eq(status, "open")), or add onConflictDoNothing() to an insert. An empty RETURNING means the write did not apply, and a read after it can say why. ${RACE_ESCAPE}`;
const kvWriteMessage = (line) =>
  `R15: this key is read at line ${line}, and another request can change it before this write. Make one call: take(key) uses a value once, add(key, value) writes a free key, and update(key, change) changes a value. ${RACE_ESCAPE}`;

/** The calls chained onto `call`, by method name, and the outermost of them. */
const chainFrom = (call) => {
  const args = new Map();
  let top = call;
  while (
    top.parent.type === "MemberExpression" &&
    top.parent.object === top &&
    top.parent.parent.type === "CallExpression" &&
    top.parent.parent.callee === top.parent
  ) {
    const member = top.parent;
    top = member.parent;
    args.set(memberName(member), top.arguments);
  }
  return { args, top };
};

/** The function `node` runs in. A `rows.map()` callback counts as part of the function around it. */
const ownerOf = (node) => {
  for (let fn = node.parent; fn; fn = fn.parent) {
    if (!FUNCTIONS.has(fn.type)) continue;
    const callee = fn.parent.type === "CallExpression" ? fn.parent.callee : null;
    if (callee?.type !== "MemberExpression" || !ITERATORS.has(memberName(callee))) return fn;
  }
  return null;
};

/** Whether `fn` awaits `node`, returns it to its caller, or only builds it (null), as for a subquery. */
const settledBy = (node, fn) => {
  let how = null;
  let child = node;
  for (; child.parent !== fn; child = child.parent) {
    if (child.parent.type === "AwaitExpression") how = "await";
    if (child.parent.type === "ReturnStatement") how = "return";
  }
  return how ?? (child.type === "BlockStatement" ? null : "return");
};

/** Where the code after `node` can no longer run: the end of an `if` branch that returns or throws. */
const branchEnd = (node, fn) => {
  for (let block = node.parent; block !== fn; block = block.parent) {
    if (block.type !== "BlockStatement" || block.parent.type !== "IfStatement") continue;
    const last = block.body.at(-1).type;
    if (last === "ReturnStatement" || last === "ThrowStatement") return block.end;
  }
  return Infinity;
};

const isLiteral = (node) =>
  node?.type === "Literal" || (node?.type === "ArrayExpression" && node.elements.every(isLiteral));

export default {
  meta: { name: "repo" },
  rules: {
    "no-restricted-require": {
      meta: { schema: [{ type: "object" }] },
      create(context) {
        const { regex, message } = context.options[0];
        const restricted = new RegExp(regex);
        return {
          CallExpression(node) {
            const [source] = node.arguments;
            if (
              node.callee.type === "Identifier" &&
              node.callee.name === "require" &&
              source?.type === "Literal" &&
              restricted.test(String(source.value))
            )
              context.report({ node, message });
          },
        };
      },
    },
    "no-package-transaction": {
      create(context) {
        const dbNames = new Set(DB_NAMES);
        const isDb = (node) => {
          const target = unparenthesized(node);
          switch (target.type) {
            case "Identifier":
              return dbNames.has(target.name);
            case "MemberExpression":
              return !target.computed && DB_NAMES.includes(target.property.name);
            case "CallExpression":
              return isDb(target.callee);
            default:
              return false;
          }
        };
        const isDbType = (type) =>
          (type?.type === "TSTypeReference" &&
            type.typeName.type === "Identifier" &&
            dbNames.has(type.typeName.name)) ||
          (type?.type === "TSTypeQuery" && isDb(type.exprName));
        const returnsDb = (fn) =>
          fn.body.type === "BlockStatement"
            ? fn.body.body.some(
                (s) => s.type === "ReturnStatement" && s.argument && isDb(s.argument),
              )
            : isDb(fn.body);
        return {
          ImportDeclaration(node) {
            if (!DATABASE_MODULE.test(node.source.value)) return;
            for (const s of node.specifiers) dbNames.add(s.local.name);
          },
          Identifier(node) {
            if (isDbType(node.typeAnnotation?.typeAnnotation)) dbNames.add(node.name);
          },
          VariableDeclarator(node) {
            if (
              node.id.type === "Identifier" &&
              node.init &&
              (isDb(node.init) || (FUNCTIONS.has(node.init.type) && returnsDb(node.init)))
            ) {
              dbNames.add(node.id.name);
            }
            if (node.id.type !== "ObjectPattern") return;
            for (const p of node.id.properties) {
              if (
                p.type === "Property" &&
                !p.computed &&
                DB_NAMES.includes(p.key.name) &&
                p.value.type === "Identifier"
              )
                dbNames.add(p.value.name);
            }
          },
          AssignmentExpression(node) {
            if (node.left.type === "Identifier" && isDb(node.right)) dbNames.add(node.left.name);
          },
          FunctionDeclaration(node) {
            if (node.id && returnsDb(node)) dbNames.add(node.id.name);
          },
          CallExpression(node) {
            const callee = node.callee;
            if (callee.type !== "MemberExpression") return;
            const name = callee.computed ? callee.property.value : callee.property.name;
            if (name === "transaction" && isDb(callee.object)) {
              context.report({ node, message: TRANSACTION_MESSAGE });
            }
          },
        };
      },
    },
    "no-session-invalid": {
      create(context) {
        const reported = new Set();
        const report = (node) => {
          if (reported.has(node.start)) return;
          reported.add(node.start);
          context.report({ node, message: SESSION_INVALID_MESSAGE });
        };
        const consts = new Map();
        const lookup = (id) => {
          if (!consts.has(id.name)) return null;
          for (let scope = context.sourceCode.getScope(id); scope; scope = scope.upper) {
            if (!scope.set.has(id.name)) continue;
            return MODULE_SCOPES.has(scope.type) ? consts.get(id.name) : null;
          }
          return null;
        };
        const check = (node) => {
          if (SESSION_INVALID_NAMES.has(staticString(node, lookup))) report(node);
        };
        return {
          Identifier(node) {
            if (SESSION_INVALID_NAMES.has(node.name)) report(node);
          },
          VariableDeclarator(node) {
            const declaration = node.parent;
            const topLevel =
              declaration.parent.type === "Program" ||
              declaration.parent.type === "ExportNamedDeclaration";
            if (declaration.kind !== "const" || !topLevel) return;
            if (node.id.type !== "Identifier" || !node.init) return;
            const value = staticString(node.init, lookup);
            if (value !== null) consts.set(node.id.name, value);
          },
          Literal: check,
          TemplateLiteral: check,
          BinaryExpression: check,
        };
      },
    },
    "no-hand-mounted-route": {
      create(context) {
        const servesClient = basename(context.filename).startsWith("entry.");
        const reported = new Set();
        const report = (node) => {
          if (reported.has(node)) return;
          reported.add(node);
          context.report({ node, message: HAND_MOUNTED_MESSAGE });
        };
        const variableOf = (id) => {
          for (let scope = context.sourceCode.getScope(id); scope; scope = scope.upper) {
            if (scope.set.has(id.name)) return scope.set.get(id.name);
          }
          return null;
        };
        /** What this file sets a variable to, wherever it does so. */
        const valuesOf = (id) =>
          (variableOf(id)?.references ?? [])
            .filter(({ identifier, writeExpr }) => writeExpr && WRITES.has(identifier.parent.type))
            .map(({ writeExpr }) => writeExpr);
        const isBuilder = (value, seen = new Set()) => {
          const callee = uncast(value);
          if (seen.has(callee)) return false;
          seen.add(callee);
          if (callee.type === "MemberExpression") return APP_BUILDERS.has(memberName(callee));
          if (callee.type !== "Identifier") return false;
          const imported = variableOf(callee)?.defs[0]?.node.imported;
          return (
            APP_BUILDERS.has(imported ? (imported.name ?? imported.value) : callee.name) ||
            valuesOf(callee).some((each) => isBuilder(each, seen))
          );
        };
        /** What an app builder returned, a variable that holds it, or a chain on either. */
        const isApp = (value, seen = new Set()) => {
          const node = uncast(value);
          if (seen.has(node)) return false;
          seen.add(node);
          switch (node.type) {
            case "Identifier":
              return valuesOf(node).some((each) => isApp(each, seen));
            case "ConditionalExpression":
              return isApp(node.consequent, seen) || isApp(node.alternate, seen);
            case "LogicalExpression":
              return isApp(node.left, seen) || isApp(node.right, seen);
            case "AssignmentExpression":
              return isApp(node.right, seen);
            case "CallExpression": {
              const callee = uncast(node.callee);
              return (
                isBuilder(callee) ||
                (callee.type === "MemberExpression" && isApp(callee.object, seen))
              );
            }
            default:
              return false;
          }
        };
        /** The `routes` keys of an options object, through the variables and spreads of this file. */
        const routesIn = (value, seen = new Set()) => {
          const node = uncast(value);
          if (seen.has(node)) return [];
          seen.add(node);
          if (node.type === "Identifier")
            return valuesOf(node).flatMap((each) => routesIn(each, seen));
          if (node.type !== "ObjectExpression") return [];
          return node.properties.flatMap((property) => {
            if (property.type === "SpreadElement") return routesIn(property.argument, seen);
            const { key, computed } = property;
            const name = !computed && key.type === "Identifier" ? key.name : key.value;
            return name === "routes" ? [property] : [];
          });
        };
        return {
          CallExpression(node) {
            const callee = uncast(node.callee);
            const [first] = node.arguments;
            if (isBuilder(callee) && first) routesIn(first).forEach(report);
            if (
              callee.type === "MemberExpression" &&
              MOUNT_METHODS.has(memberName(callee)) &&
              isApp(callee.object) &&
              !(servesClient && first && CLIENT_FALLBACK.has(staticString(first, () => null)))
            )
              report(callee.property);
          },
        };
      },
    },
    "no-raw-env": {
      create(context) {
        const report = (node) => context.report({ node, message: RAW_ENV_MESSAGE });
        return {
          MemberExpression(node) {
            if (isEnvKey(node.property, node.computed) && isProcess(node.object)) report(node);
          },
          VariableDeclarator(node) {
            if (
              node.id.type === "ObjectPattern" &&
              node.init &&
              isProcess(node.init) &&
              node.id.properties.some((p) => p.type === "Property" && isEnvKey(p.key, p.computed))
            )
              report(node);
          },
          ImportDeclaration(node) {
            if (node.source.value !== "node:process" && node.source.value !== "process") return;
            for (const s of node.specifiers) {
              if (s.type === "ImportSpecifier" && s.imported.name === "env") report(s);
            }
          },
        };
      },
    },
    "breadcrumbs-children": {
      create(context) {
        return {
          JSXElement(node) {
            if (jsxName(node) !== "Breadcrumbs") return;
            const page = node.openingElement.attributes.find(
              (a) => a.type === "JSXAttribute" && a.name.name === "page",
            );
            for (const el of [...node.children, page?.value].flatMap(renderedElements)) {
              if (!LIST_PARTS.has(jsxName(el))) continue;
              context.report({
                node: el,
                message: `R5c: Breadcrumbs renders each crumb in its own <li> and places the separators, so <${jsxName(el)}> inside it nests an <li> in an <li>. Pass the link or button itself: <Breadcrumbs page="Current"><Link to="/parent">Parent</Link></Breadcrumbs>.`,
              });
            }
          },
        };
      },
    },
    "no-manual-date-ops": {
      create(context) {
        const report = (node) => context.report({ node, message: MANUAL_DATE_OPS_MESSAGE });
        return {
          CallExpression(node) {
            const callee = unparenthesized(node.callee);
            if (callee.type !== "MemberExpression") return;
            const name = memberName(callee);
            if (!name) return;
            if (DATE_MUTATORS.has(name) || DATE_PART_GETTERS.has(name)) {
              report(node);
              return;
            }
            if (name === "UTC" && isDateGlobal(callee.object)) {
              report(node);
            }
          },
          NewExpression(node) {
            if (!isDateGlobal(node.callee)) return;
            if (node.arguments.length >= 2) {
              report(node);
              return;
            }
            if (node.arguments.length === 1) {
              const arg = unparenthesized(node.arguments[0]);
              if (
                arg.type === "BinaryExpression" &&
                (arg.operator === "+" || arg.operator === "-")
              ) {
                report(node);
              }
            }
          },
        };
      },
    },
    "no-read-then-write": {
      create(context) {
        const text = (node) => context.sourceCode.getText(node);
        const functions = new Map();
        const kvStores = new Set();
        /** Each function's reads, writes and calls. */
        const steps = new Map();
        const record = (node, step) => {
          const owner = ownerOf(node);
          if (!owner) return;
          const how = settledBy(node, owner);
          const line = node.loc.start.line;
          const until = branchEnd(node, owner);
          steps.set(owner, [
            ...(steps.get(owner) ?? []),
            { ...step, how, line, until, end: node.end },
          ]);
        };

        const isDb = (node) =>
          (node.type === "MemberExpression" ? memberName(node) : node.name) === "db";
        const tableName = (node) => text(node).split(".").at(-1);
        /** The columns a WHERE matches by equality, or null when it tests anything else. */
        const matchedColumns = (where) => {
          if (!where) return [];
          const name = where.type === "CallExpression" && where.callee.name;
          if (name === "eq" || name === "inArray") {
            const [column, value] = where.arguments;
            return [{ name: text(column), literal: isLiteral(value) }];
          }
          if (name !== "and") return null;
          const columns = where.arguments.map(matchedColumns);
          return columns.includes(null) ? null : columns.flat();
        };

        const recordQuery = (node, method) => {
          const { args, top } = chainFrom(node);
          const columns = matchedColumns(args.get("where")?.[0]);
          if (method === "select" || method === "selectDistinct") {
            const isSubquery = top.parent.type === "CallExpression";
            const from = args.get("from")?.[0];
            if (from && !isSubquery) {
              record(top, { kind: "read", target: tableName(from), columns });
            }
          } else if (method === "update" || method === "delete" || method === "insert") {
            const target = tableName(node.arguments[0]);
            const settlesConflicts =
              args.has("onConflictDoNothing") ||
              args.has("onConflictDoUpdate") ||
              args.has("select");
            record(top, {
              kind: "write",
              target,
              columns: settlesConflicts ? null : columns,
              node,
              message: (readLine) => tableWriteMessage(target, readLine),
            });
          }
        };

        const recordKv = (node, method) => {
          const store = node.callee.object.name;
          const target = `${store}[${text(node.arguments[0])}]`;
          const step = { store, target, columns: [], node, message: kvWriteMessage };
          if (method === "get" || method === "has") record(node, { ...step, kind: "read" });
          if (method === "set" || method === "delete") record(node, { ...step, kind: "write" });
        };

        const readsOf = (fn, seen = new Set()) => {
          if (!fn || seen.has(fn)) return [];
          seen.add(fn);
          return (steps.get(fn) ?? []).flatMap((step) => {
            if (step.kind === "read") return step.how ? [step] : [];
            return step.kind === "call" ? readsOf(functions.get(step.name), seen) : [];
          });
        };
        /**
         * True when the write's WHERE only finds the row that was read. A literal, as in
         * `eq(todos.completed, true)`, tests its state, unless it is the key both look up.
         */
        const isBlind = ({ columns }, read) => {
          if (!columns) return false;
          const sameKey = columns.every((c) => read.columns?.some((r) => r.name === c.name));
          const testsState = columns.some((c) => c.literal);
          return columns.length < 2 ? sameKey || !testsState : sameKey && !testsState;
        };

        return {
          ImportDeclaration(node) {
            if (!KV_MODULE.test(node.source.value)) return;
            for (const s of node.specifiers)
              if (s.imported?.name === "kv") kvStores.add(s.local.name);
          },
          FunctionDeclaration(node) {
            if (node.id) functions.set(node.id.name, node);
          },
          VariableDeclarator(node) {
            if (node.id.type !== "Identifier" || !node.init) return;
            if (FUNCTIONS.has(node.init.type)) functions.set(node.id.name, node.init);
            if (KV_FACTORIES.has(node.init.callee?.name)) kvStores.add(node.id.name);
          },
          CallExpression(node) {
            const { callee } = node;
            if (callee.type === "Identifier") {
              record(node, { kind: "call", name: callee.name });
              return;
            }
            if (callee.type !== "MemberExpression") return;
            const method = memberName(callee);
            if (isDb(callee.object)) recordQuery(node, method);
            else if (callee.object.type === "Identifier" && node.arguments[0])
              recordKv(node, method);
          },
          "Program:exit"() {
            for (const own of steps.values()) {
              const reads = [];
              for (const step of own.toSorted((a, b) => a.end - b.end)) {
                if (step.store && !kvStores.has(step.store)) continue;
                if (step.kind === "write") {
                  const read = reads.find(
                    (r) => r.target === step.target && step.end < r.until && isBlind(step, r),
                  );
                  if (read) context.report({ node: step.node, message: step.message(read.line) });
                } else if (step.how === "await") {
                  const found = step.kind === "read" ? [step] : readsOf(functions.get(step.name));
                  reads.push(...found.map((read) => ({ ...read, until: step.until })));
                }
              }
            }
          },
        };
      },
    },
    /**
     * `regex` names the modules the browser may bundle, both the file in hand
     * and what it imports, so none of them reaches server code through another.
     */
    "web-neutral-imports": {
      meta: { schema: [{ type: "object" }] },
      create(context) {
        const { regex, message } = context.options[0];
        const neutral = new RegExp(regex);
        const isNeutral = (source) =>
          neutral.test(source.startsWith(".") ? resolve(context.filename, "..", source) : source);
        const isValueFrom = (node) =>
          node.source && node.importKind !== "type" && node.exportKind !== "type";
        const definesContract = ({ source, specifiers = [] }) =>
          specifiers.some(
            ({ type, imported }) =>
              imported?.name === "defineContract" ||
              (type === "ImportNamespaceSpecifier" && /\/contract(\.[jt]s)?$/.test(source.value)),
          );
        let applies = neutral.test(context.filename);
        const check = (node) => {
          if (applies && !isNeutral(String(node.source.value))) context.report({ node, message });
        };
        return {
          Program(program) {
            const sources = program.body.filter(isValueFrom);
            applies ||= sources.some(definesContract);
            sources.forEach(check);
          },
          ImportExpression: check,
        };
      },
    },
    /**
     * Any use of `apiClient` but `onUnauthorized`, so a new verb, a destructured
     * one and an alias are caught too. A re-export of the module is caught where
     * it is written, so a barrel cannot hand the client on.
     */
    "no-raw-api-client": {
      create(context) {
        const isApi = (source) => {
          const from = source && staticString(source, () => null);
          return (
            typeof from === "string" &&
            API_CLIENT_MODULE.test(
              from.startsWith(".") ? resolve(context.filename, "..", from) : from,
            )
          );
        };
        const report = (node) => context.report({ node, message: API_CLIENT_MESSAGE });
        const isType = (node) => node.importKind === "type" || node.exportKind === "type";
        // `import { "apiClient" as http }` names it with a string.
        const isClient = (name) => (name?.name ?? name?.value) === "apiClient";
        const isMember = (node) =>
          node.parent.type === "MemberExpression" && node.parent.object === node;
        const isAllowedUse = (client) =>
          client.parent.type === "TSTypeQuery" ||
          (isMember(client) && memberName(client.parent) === "onUnauthorized");
        // Of the whole module, only reading an export by name: `api.ApiError`.
        const isAllowedApiUse = (api) => {
          const { parent } = api;
          if (isMember(api)) {
            const name = memberName(parent);
            return name === "apiClient" ? isAllowedUse(parent) : name !== null;
          }
          if (parent.type === "VariableDeclarator" && parent.id.type === "ObjectPattern") {
            return parent.id.properties.every(
              ({ key, computed }) => key && !computed && !isClient(key),
            );
          }
          return parent.type === "TSTypeQuery" || parent.type === "TSQualifiedName";
        };
        return {
          ImportDeclaration(node) {
            if (isType(node) || !isApi(node.source)) return;
            for (const specifier of node.specifiers) {
              const isNamespace = specifier.type === "ImportNamespaceSpecifier";
              if (isType(specifier) || !(isNamespace || isClient(specifier.imported))) continue;
              const isAllowed = isNamespace ? isAllowedApiUse : isAllowedUse;
              const [variable] = context.sourceCode.getDeclaredVariables(specifier);
              for (const { identifier } of variable.references) {
                if (!isAllowed(identifier)) report(identifier);
              }
            }
          },
          ImportExpression(node) {
            if (isApi(node.source)) report(node);
          },
          ExportAllDeclaration(node) {
            if (!isType(node) && isApi(node.source)) report(node);
          },
          ExportNamedDeclaration(node) {
            if (isType(node) || !isApi(node.source)) return;
            for (const specifier of node.specifiers) {
              if (!isType(specifier) && isClient(specifier.local)) report(specifier);
            }
          },
        };
      },
    },
    "no-nested-breadcrumb-separator": {
      create(context) {
        return {
          JSXElement(node) {
            if (jsxName(node) !== "BreadcrumbSeparator") return;
            for (let p = node.parent; p; p = p.parent) {
              if (jsxName(p) !== "BreadcrumbItem") continue;
              context.report({
                node,
                message:
                  "R5b: BreadcrumbSeparator renders an <li>, so inside BreadcrumbItem it nests an <li> in an <li> (40a8092, e017985). Make it a sibling of the items: <BreadcrumbItem>...</BreadcrumbItem><BreadcrumbSeparator />.",
              });
              return;
            }
          },
        };
      },
    },
  },
};
