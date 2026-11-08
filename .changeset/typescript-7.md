---
"groot": minor
---

chore(deps): TypeScript 7, the native compiler

`pnpm typecheck`, the pre-push hook and every typecheck gate now run `tsc` 7.
TypeScript 7 ships no classic JS API, so the scripts that walk the AST
(`scripts/check-kit-exports.ts`, `scripts/check-typecheck-coverage.ts`,
`scripts/codemods/remove-dead-code.ts`) import it from
`@typescript/typescript6`, Microsoft's side-by-side TS 6 package. A child
project that adds its own AST script should do the same.
