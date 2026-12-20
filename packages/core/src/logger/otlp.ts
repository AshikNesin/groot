/**
 * OpenTelemetry log export over OTLP/HTTP, Node only.
 *
 * Off unless the standard `OTEL_EXPORTER_OTLP_LOGS_ENDPOINT` or
 * `OTEL_EXPORTER_OTLP_ENDPOINT` is set. When on, a log forwarder
 * (`addLogForwarder`) turns every record the console gets into an OTel log
 * record and a batch processor ships it to the collector, protobuf by default
 * or JSON with `OTEL_EXPORTER_OTLP_(LOGS_)PROTOCOL=http/json`. The stock
 * exporter adds `OTEL_EXPORTER_OTLP_(LOGS_)HEADERS`, and the resource takes
 * `OTEL_SERVICE_NAME` and `OTEL_RESOURCE_ATTRIBUTES`, over `config.app.name`.
 *
 * Logging never waits on the collector: the queue drops on overflow, and
 * after a failed export batches are dropped for a doubling wait (1 s to 60 s)
 * instead of piling up against a collector that is down.
 *
 * The Node entry calls `startLogExportFromEnv()` after `bootstrap()` and
 * `stop()` on shutdown. Workers have no exporter here; use Workers Logs.
 */
import {
  SeverityNumber,
  type Attributes,
  type LogRecord as OtelLogRecord,
} from "@opentelemetry/api";
import { ExportResultCode, type ExportResult } from "@opentelemetry/core";
import { OTLPLogExporter as JsonLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { OTLPLogExporter as ProtobufLogExporter } from "@opentelemetry/exporter-logs-otlp-proto";
import { detectResources, envDetector, resourceFromAttributes } from "@opentelemetry/resources";
import {
  BatchLogRecordProcessor,
  LoggerProvider,
  type LogRecordExporter,
  type ReadableLogRecord,
} from "@opentelemetry/sdk-logs";
import { config } from "../config";
import { getRequestContext } from "../context";
import { env, type Env } from "../env";
import { addLogForwarder, logger, type LogLevel, type LogRecord } from "./index";

export const OTLP_PROTOCOLS = ["http/protobuf", "http/json"] as const;

export type OtlpProtocol = (typeof OTLP_PROTOCOLS)[number];

export interface OtlpLogPlan {
  /** The full logs URL, ending in `/v1/logs` when built from the base endpoint. */
  url: string;
  protocol: OtlpProtocol;
}

/**
 * What the environment asks for: a plan, or none with the reason export stays
 * off (`null` when no endpoint is set, which is the quiet default).
 */
export type OtlpLogDecision = { plan: OtlpLogPlan } | { plan: null; reason: string | null };

type OtelEnv = Pick<
  Env,
  | "OTEL_EXPORTER_OTLP_ENDPOINT"
  | "OTEL_EXPORTER_OTLP_LOGS_ENDPOINT"
  | "OTEL_EXPORTER_OTLP_PROTOCOL"
  | "OTEL_EXPORTER_OTLP_LOGS_PROTOCOL"
  | "OTEL_LOGS_EXPORTER"
>;

const LOGS_PATH = "/v1/logs";

const SEVERITY: Record<Exclude<LogLevel, "silent">, SeverityNumber> = {
  trace: SeverityNumber.TRACE,
  debug: SeverityNumber.DEBUG,
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
  fatal: SeverityNumber.FATAL,
};

const BATCH = {
  maxQueueSize: 2048,
  maxExportBatchSize: 512,
  scheduledDelayMillis: 2000,
  exportTimeoutMillis: 10_000,
};

const BACKOFF = { firstMillis: 1000, maxMillis: 60_000 };

const SHUTDOWN_WAIT_MILLIS = 5000;

const ERROR_KEYS: ReadonlySet<string> = new Set(["err", "error"]);

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

function isOtlpProtocol(value: string): value is OtlpProtocol {
  return (OTLP_PROTOCOLS as readonly string[]).includes(value);
}

/** Decide from the standard `OTEL_*` variables whether and where to export logs. */
export function otlpLogPlan(source: OtelEnv = env): OtlpLogDecision {
  const base = source.OTEL_EXPORTER_OTLP_ENDPOINT;
  const url =
    source.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT ??
    (base ? `${base.replace(/\/+$/, "")}${LOGS_PATH}` : undefined);
  if (!url) return { plan: null, reason: null };

  const exporters = (source.OTEL_LOGS_EXPORTER ?? "otlp")
    .split(",")
    .map((name) => name.trim().toLowerCase());
  if (exporters.includes("none")) {
    return { plan: null, reason: "OTEL_LOGS_EXPORTER is none, so no logs are exported." };
  }
  if (!exporters.includes("otlp")) {
    return {
      plan: null,
      reason: `OTEL_LOGS_EXPORTER is ${source.OTEL_LOGS_EXPORTER}; only otlp is supported.`,
    };
  }
  const protocol =
    source.OTEL_EXPORTER_OTLP_LOGS_PROTOCOL ??
    source.OTEL_EXPORTER_OTLP_PROTOCOL ??
    "http/protobuf";
  if (!isOtlpProtocol(protocol)) {
    return {
      plan: null,
      reason: `OTLP protocol ${protocol} is not supported; use ${OTLP_PROTOCOLS.join(" or ")}.`,
    };
  }
  if (!isHttpUrl(url)) {
    return {
      plan: null,
      reason: `The OTLP logs endpoint "${url}" is not an http:// or https:// URL.`,
    };
  }
  return { plan: { url, protocol } };
}

export type Clock = () => number;

/**
 * Wrap an exporter so that after a failed export, batches are dropped without
 * calling the collector for a wait that doubles per failure (1 s up to 60 s).
 */
export function withBackoff(inner: LogRecordExporter, now: Clock = Date.now): LogRecordExporter {
  let failures = 0;
  let resumeAt = 0;
  return {
    export(logs: ReadableLogRecord[], done: (result: ExportResult) => void) {
      if (now() < resumeAt) {
        done({
          code: ExportResultCode.FAILED,
          error: new Error("The collector failed recently; logs are dropped until it is retried."),
        });
        return;
      }
      inner.export(logs, (result) => {
        if (result.code === ExportResultCode.SUCCESS) {
          failures = 0;
        } else {
          failures += 1;
          resumeAt = now() + Math.min(BACKOFF.maxMillis, BACKOFF.firstMillis * 2 ** (failures - 1));
        }
        done(result);
      });
    },
    forceFlush: () => inner.forceFlush(),
    shutdown: () => inner.shutdown(),
  };
}

function isSerializedError(
  value: unknown,
): value is { name?: unknown; message: string; stack?: unknown } {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { message?: unknown }).message === "string"
  );
}

function attributeValue(value: unknown): Attributes[string] {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "bigint") return value.toString();
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** A logger record as an OTel log record: `err` becomes `exception.*`, the request id rides along. */
function toOtelRecord(record: LogRecord): OtelLogRecord {
  const { level, time, msg, ...data } = record;
  const attributes: Attributes = {};
  let exception = false;
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    if (!exception && ERROR_KEYS.has(key) && isSerializedError(value)) {
      exception = true;
      if (typeof value.name === "string") attributes["exception.type"] = value.name;
      attributes["exception.message"] = value.message;
      if (typeof value.stack === "string") attributes["exception.stacktrace"] = value.stack;
      continue;
    }
    attributes[key] = attributeValue(value);
  }
  const requestId = getRequestContext()?.requestId;
  if (requestId && attributes.requestId === undefined) attributes.requestId = requestId;
  return {
    timestamp: new Date(time),
    severityNumber: level === "silent" ? SeverityNumber.UNSPECIFIED : SEVERITY[level],
    severityText: level.toUpperCase(),
    body: msg,
    attributes,
  };
}

export interface LogExport {
  plan: OtlpLogPlan;
  /** Send what is queued now. */
  flush(): Promise<void>;
  /** Stop forwarding, then flush and shut the exporter down (bounded wait). */
  stop(): Promise<void>;
}

export interface LogExportOptions {
  /** `service.name` unless `OTEL_SERVICE_NAME` or `OTEL_RESOURCE_ATTRIBUTES` sets one. */
  serviceName: string;
  now?: Clock;
  /** How long one export may take before it counts as failed. Default: 10 s. */
  exportTimeoutMillis?: number;
}

/** Start exporting every logged record to the plan's collector. */
export function startLogExport(plan: OtlpLogPlan, options: LogExportOptions): LogExport {
  const exporterOptions = {
    url: plan.url,
    timeoutMillis: options.exportTimeoutMillis ?? BATCH.exportTimeoutMillis,
  };
  const stock =
    plan.protocol === "http/json"
      ? new JsonLogExporter(exporterOptions)
      : new ProtobufLogExporter(exporterOptions);
  const exporter = withBackoff(stock, options.now ?? Date.now);
  const resource = resourceFromAttributes({ "service.name": options.serviceName }).merge(
    detectResources({ detectors: [envDetector] }),
  );
  const provider = new LoggerProvider({
    resource,
    processors: [
      new BatchLogRecordProcessor({
        exporter,
        ...BATCH,
        exportTimeoutMillis: exporterOptions.timeoutMillis,
      }),
    ],
  });
  const otel = provider.getLogger("groot");
  const detach = addLogForwarder((record) => otel.emit(toOtelRecord(record)));

  return {
    plan,
    flush: () => provider.forceFlush(),
    async stop() {
      detach();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const waited = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, SHUTDOWN_WAIT_MILLIS);
        timer.unref?.();
      });
      const shutdown = provider.shutdown().catch((error: unknown) => {
        logger.warn({ err: error }, "The OTLP log exporter did not shut down cleanly");
      });
      await Promise.race([shutdown, waited]);
      clearTimeout(timer);
    },
  };
}

function withoutCredentials(raw: string): string {
  const url = new URL(raw);
  url.username = "";
  url.password = "";
  return url.href;
}

/**
 * Start export when the environment asks for it; `null` when it does not.
 * Call after `bootstrap()`, which loads `env` and `config`.
 */
export function startLogExportFromEnv(source: OtelEnv = env): LogExport | null {
  const decision = otlpLogPlan(source);
  if (!decision.plan) {
    if (decision.reason) logger.warn(decision.reason);
    return null;
  }
  const running = startLogExport(decision.plan, { serviceName: config.app.name });
  logger.info(
    { endpoint: withoutCredentials(decision.plan.url), protocol: decision.plan.protocol },
    "Exporting logs over OTLP",
  );
  return running;
}
