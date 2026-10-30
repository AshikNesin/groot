---
"@groot/core": major
"@groot/jobs": major
---

One HTTP-error module: `packages/core/src/errors` collapsed from six files into one `index.ts` holding `HttpError`, the `Boom` factories, the SQLite constraint mapping, the thrown-value normalisation and the error-reporting seam.

- **Breaking:** unused `Boom` factories removed (`paymentRequired`, `methodNotAllowed`, `notAcceptable`, `clientTimeout`, `gone`, `teapot`, `locked`, `illegal`, `internal`, `notImplemented`, `gatewayTimeout`). `Boom.boomify(err, { statusCode })` covers arbitrary statuses.
- **Breaking:** the object-form `BoomOptions` overload is gone; factories take `(message?, data?, code?)` and `code` is now any string, not just `ErrorCodeValue`.
- **Breaking:** `HttpError.isServer` removed (no readers); use `statusCode >= 500`.
- **Breaking:** `ErrorCode` keeps only the codes core itself uses (`VALIDATION_ERROR`, `NOT_FOUND`, `RATE_LIMIT_EXCEEDED`, `UPLOAD_RATE_LIMIT_EXCEEDED`, `INTERNAL_ERROR`); the `ErrorCodeEnum`/`ErrorCodeKey` aliases and `isDbConstraintError` are removed. The job-domain codes (`JOB_NOT_FOUND`, `JOB_NAME_INVALID`, `JOB_SCHEDULE_VALIDATION_ERROR`) moved from core into `@groot/jobs` as plain string codes.
- `toHttpError` is now the single normaliser the error handler uses: `HttpError` passes through, SQLite constraints map to 409/400, Hono's `HTTPException` keeps its status, anything else becomes a 500. `reportError`/`setErrorReporter` are unchanged.

Migration: replace removed factories with the nearest kept one or `boomify`; pass domain codes as string literals.
