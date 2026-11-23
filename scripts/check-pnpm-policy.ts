#!/usr/bin/env tsx
/**
 * Supply-chain policy guard for pnpm-workspace.yaml.
 *
 * Encodes the repo's hardening policy as a build failure instead of a
 * convention, so it cannot be quietly weakened in a merge or a bulk config
 * edit:
 *
 *  1. `minimumReleaseAge` and `trustPolicy` must be present with their
 *     agreed values. trustPolicy: no-downgrade refuses packages whose
 *     provenance/signature trust weakens between resolutions; the
 *     release-age gate blocks same-day publish-malware-then-unpublish
 *     attacks.
 *  2. `trustPolicyExclude` entries must be exact `name@version` pins. A bare
 *     `name` exempts every release of a package: pnpm accepts that here, and
 *     it is the weakening this check exists to prevent. (pnpm itself refuses
 *     a version range in this list; the guard fails it too, naming the
 *     entry, rather than rely on which forms pnpm rejects.)
 *
 * The file is parsed with js-yaml, a direct dependency the other checks in
 * scripts/ use too, so this reads the same list pnpm does however it is
 * written. An earlier line scanner read only the `- item` lines under the
 * key, so `trustPolicyExclude: ["semver"]` passed with nothing checked.
 *
 * Usage:  pnpm check:pnpm-policy
 * Exit:   0 = policy intact, 1 = weakened or malformed.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { load } from "js-yaml";

const EXPECTED = {
  minimumReleaseAge: "1440",
  trustPolicy: "no-downgrade",
} as const;

export interface Failure {
  key: string;
  problem: string;
}

/** Exact `name@version` pin: full `major.minor.patch`, with an optional prerelease or build. */
const EXACT_PIN = /^(?:@[\w.-]+\/)?[\w.-]+@\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/;

/**
 * Pure verdict over the workspace file's text. Exported for tests.
 *
 * The file is parsed as YAML, so the guard reads what pnpm reads: a list
 * written on one line (`trustPolicyExclude: ["pkg@*"]`) is the same list as
 * one `- item` per line, and a scanner over lines is where the two diverge.
 */
export function evaluatePolicy(yaml: string): Failure[] {
  const failures: Failure[] = [];

  let parsed: unknown;
  try {
    parsed = load(yaml);
  } catch (error) {
    return [
      { key: "pnpm-workspace.yaml", problem: `is not valid YAML: ${String(error).split("\n")[0]}` },
    ];
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return [{ key: "pnpm-workspace.yaml", problem: "is not a YAML mapping" }];
  }
  const entries = parsed as Record<string, unknown>;

  for (const [key, expected] of Object.entries(EXPECTED)) {
    const actual = entries[key];
    if (actual === undefined || actual === null) {
      failures.push({ key, problem: "missing" });
    } else if (String(actual) !== expected) {
      failures.push({ key, problem: `expected "${expected}", found "${String(actual)}"` });
    }
  }

  // trustPolicyExclude: exact pins only. An absent or empty list is the
  // strongest state and valid.
  const excludes = entries.trustPolicyExclude;
  if (excludes !== undefined && excludes !== null) {
    if (!Array.isArray(excludes) || excludes.some((item) => typeof item !== "string")) {
      failures.push({
        key: "trustPolicyExclude",
        problem: "must be a list of name@version strings",
      });
    } else {
      for (const pin of excludes) {
        if (!EXACT_PIN.test(pin)) {
          failures.push({
            key: "trustPolicyExclude",
            problem: `"${pin}" is not an exact name@version pin`,
          });
        }
      }
    }
  }

  return failures;
}

if (process.argv[1]?.endsWith("check-pnpm-policy.ts")) {
  const ROOT = new URL("..", import.meta.url).pathname;
  const failures = evaluatePolicy(readFileSync(join(ROOT, "pnpm-workspace.yaml"), "utf8"));

  for (const { key, problem } of failures) {
    console.error(`✗ pnpm-workspace.yaml: ${key} ${problem}`);
  }
  if (failures.length > 0) {
    console.error(
      "\nThe install-hardening policy is load-bearing (see the comment block in pnpm-workspace.yaml). " +
        "Restore the guarded keys, or use exact name@version excludes.",
    );
    process.exit(1);
  }
  console.log("✓ pnpm policy intact (minimumReleaseAge, trustPolicy, exact excludes)");
}
