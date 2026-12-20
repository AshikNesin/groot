# Log export (OpenTelemetry)

The Node server can send its structured logs to any OpenTelemetry collector
over OTLP/HTTP (Grafana, Honeycomb, Datadog, an OpenTelemetry Collector, ...).
It is off by default; while it is off, no exporter exists and the logger does
no extra work.

## Turn it on

Set the standard OpenTelemetry variables; groot adds no names of its own:

| Variable                                        | Meaning                                                               |
| ----------------------------------------------- | --------------------------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_ENDPOINT`                   | Collector base URL, e.g. `http://localhost:4318`; `/v1/logs` is added |
| `OTEL_EXPORTER_OTLP_LOGS_ENDPOINT`              | Full logs URL, used as given; wins over the base endpoint             |
| `OTEL_EXPORTER_OTLP_(LOGS_)PROTOCOL`            | `http/protobuf` (default) or `http/json`; gRPC is not supported       |
| `OTEL_EXPORTER_OTLP_(LOGS_)HEADERS`             | `key=value,key2=value2`, for auth tokens                              |
| `OTEL_SERVICE_NAME`, `OTEL_RESOURCE_ATTRIBUTES` | Resource attributes; `service.name` defaults to `config.app.name`     |
| `OTEL_LOGS_EXPORTER`                            | `none` keeps export off                                               |

When an endpoint is set but export cannot start (`OTEL_LOGS_EXPORTER=none`, a
gRPC protocol, a URL that is not http(s)), the server logs a warning saying
why and runs without export.

The Node entry (`apps/web/src/server/entry.node.ts`) calls
`startLogExportFromEnv()` after the app boots and `stop()` on shutdown, which
flushes what is queued. Cloudflare Workers have no exporter here; use Workers
Logs.

## What is sent

Every log the server writes at or above `LOG_LEVEL`, after secret scrubbing:
the message as the body, the level as severity, every field as an attribute
(objects as JSON), an `err`/`error` field as `exception.*`, and `requestId`
inside a request.

Logs are batched (`BATCH` in `packages/core/src/logger/otlp.ts`). When the
collector is down, the queue drops the overflow and export backs off
(`BACKOFF`, doubling up to a minute); the app itself never waits on the
collector.

## Other destinations

`otlp.ts` is one user of `addLogForwarder` from `@groot/core/logger`. A
forwarder receives every record the console gets and returns a function that
removes it, so an app can ship logs anywhere else the same way:

```ts
import { addLogForwarder } from "@groot/core/logger";

const stop = addLogForwarder((record) => {
  if (record.level === "error") myTracker.capture(record.msg, record);
});
```
