---
"groot": minor
---

Two new static gates, and docs that link to the todo files instead of copying
them.

- `scripts/check-server-routes.ts` fails when `isServerRoute` and
  `run_worker_first` in `wrangler.jsonc` send different paths to the app. A
  child project's gate compares its own two files, and passes when it has only
  one of them.
- `scripts/check-env-example.ts` fails when an `envSchema` key is missing from
  `.env.example`. A child that trimmed its template adds the keys back, commented
  or not, or lists `.env.example` in `additional_exclusions`.
- `.env.example` has `OTEL_EXPORTER_OTLP_LOGS_PROTOCOL`.
- The feature guides are checklists that point at the todo slice. The R8 lint
  messages name `@groot/core/database`, the one place to import `db` from.
