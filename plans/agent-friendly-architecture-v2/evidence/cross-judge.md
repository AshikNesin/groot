## Decision
**Base: A, corrected for Honker bootstrap. One graft from B.**
A targets the reproduced failures with less structural churn and more explicit acceptance gates.
B’s feature/platform split is plausible, but its additional benefit is not demonstrated.

Scores assess the **sketches against supplied evidence**, not implemented outcomes.
**5 = best; migration score means lower effort/risk.** No source changes or new verification performed.

| Criterion | A | B | Evidence-based judgment |
|---|---:|---:|---|
| Eliminates reproduced mistakes | 4 | 4 | Both address routing inference, readiness, transport, KV decoding, storage and engine selection. Neither proves elimination. |
| Smaller, deeper surfaces / explicit ownership | 4 | 4 | A seals existing capabilities; B offers cohesive feature contracts. Actual API reduction is unmeasured; B adds a platform boundary. |
| Downstream compatibility; app-schema/sync correctness | 4 | 3 | A explicitly sequences compatibility, SQLite reconciliation and sync-state preservation. B adds import, generated-client and ownership relocation risk. A’s score assumes the bootstrap correction below. |
| Migration effort/risk | 4 | 2 | A permits incremental replacement. B requires cross-cutting package, alias, startup and consumer moves without demonstrated necessity. |
| Rerunnable enforcement | 4 | 3 | A specifies more concrete gates. B names relevant checks but provides less acceptance sequencing. Neither supplies completed enforcement. |
| **Equal-weight total** | **20/25** | **16/25** | A wins primarily on delivery risk and verification specificity—not package aesthetics. |

## Graft
**B’s feature-owned browser-safe contracts and associated contract tests**, initially within existing packages.
Keep DTO validation and client/server boundary semantics together; exclude Prisma, Express and queue internals.
Do not require feature-package extraction or a new platform to obtain this benefit.
Measure success through removed duplicate contracts, validated responses and preserved consumer behavior.

## Required corrections and challenged claims
- **Honker:** native idempotent bootstrap stays. “Jobs must not be a schema writer” must mean **no unmanaged drift**, not no startup DDL.
- Define supported ownership and compatibility between app Prisma migrations and Honker-managed native bootstrap.
  A’s blanket “Prisma owns SQLite schema changes” is too strong unless that integration is demonstrated.
- **P1 proves representative public import existence only.** It does not establish signature or semver compatibility.
  Add real downstream compilation, signature checks and behavior coverage before narrowing exports.
- **P3 proves emitted dependency declaration coverage only.** It does not prove isolated, pruned deployment boot.
  Native loading, resolution and startup remain separate acceptance obligations.
- **P4’s four parity passes are insufficient.** Reconcile the reported nine Honker tables and five indexes,
  including ignored objects, across fresh databases, upgrades and repeated native bootstrap.
- B’s “feature ownership improves cohesion” and A’s “sealing makes surfaces deeper” remain hypotheses.
  Package counts and export maps alone prove neither; aliases can bypass sealing.
- Lifecycle ownership needs one closer per resource. A platform executor must not duplicate feature teardown.

## Acceptance sequence
1. Reproduce and gate P2’s jobs re-export, missing `cn` and client-alias failures across server/browser/consumer checks.
2. Establish downstream compatibility fixtures before export or signature changes; include public subpaths.
3. Test emitted artifacts from their real resolution location in isolated pruned deployments for both engines.
4. Gate provider/config mismatch, partial-startup rollback, ready-only publication and exactly-once teardown.
5. Test fresh/upgrade/repeated-bootstrap SQLite behavior; reject unmanaged schema/index drift.
6. Derive sync/test ownership checks; preserve `.groot/boilerplate-sync.json` as last-sync state/exclusions.

## Reject
- B’s wholesale core/shell replacement and new platform **for now**: extra migration cost lacks measured payoff.
- Deleting Honker bootstrap, local-only export pruning, or treating P1/P3 as stronger evidence than supplied.
- Repository boilerplate, forwarding wrappers, universal manifests, duplicate lifecycle owners and synced business schemas.