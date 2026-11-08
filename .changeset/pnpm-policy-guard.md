---
"groot": patch
---

Add a supply-chain policy guard (`pnpm check:pnpm-policy`) that fails the build when `pnpm-workspace.yaml` is weakened: `trustPolicy: no-downgrade` or the `minimumReleaseAge` gate changed or missing, or a `trustPolicyExclude` entry that is not an exact `name@version` pin (bare name, `@*`, or a range). Runs in CI next to the design-tokens check; the pure verdict is covered by `tests/server/checks/pnpm-policy.test.ts`.
