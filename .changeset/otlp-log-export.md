---
"groot": minor
"@groot/core": minor
---

Logs can be exported to an OpenTelemetry collector over OTLP/HTTP, turned on by the standard `OTEL_EXPORTER_OTLP_(LOGS_)ENDPOINT` variables (`@groot/core/logger/otlp`, wired into the Node entry). The logger gains `addLogForwarder`, which ships every record the console gets to any other destination. See `docs/guides/log-export.md`.
