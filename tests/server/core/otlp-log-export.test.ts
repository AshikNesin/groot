import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  configureLogger,
  getLoggerSettings,
  logger,
  runWithRequestContext,
} from "@groot/core/logger";
import {
  otlpLogPlan,
  startLogExport,
  startLogExportFromEnv,
  withBackoff,
  type LogExport,
} from "@groot/core/logger/otlp";

interface Collected {
  path: string;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

interface FakeCollector {
  url: string;
  requests: Collected[];
  close(): Promise<void>;
}

/** An OTLP/HTTP collector on a free port that records what it is sent. */
async function startCollector(): Promise<FakeCollector> {
  const requests: Collected[] = [];
  const server: Server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      requests.push({
        path: request.url ?? "",
        headers: request.headers,
        body: Buffer.concat(chunks),
      });
      const json = request.headers["content-type"] === "application/json";
      response.writeHead(200, {
        "content-type": json ? "application/json" : "application/x-protobuf",
      });
      response.end(json ? "{}" : "");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests,
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

type KeyValue = { key: string; value: Record<string, unknown> };

function flatten(attributes: KeyValue[] = []) {
  return Object.fromEntries(attributes.map((a) => [a.key, Object.values(a.value)[0]]));
}

/** The log records in a set of OTLP/JSON requests. */
function jsonLogs(requests: Collected[]) {
  return requests.flatMap((request) => {
    const payload = JSON.parse(request.body.toString("utf8")) as {
      resourceLogs: {
        resource: { attributes: KeyValue[] };
        scopeLogs: {
          logRecords: {
            body?: { stringValue?: string };
            severityText?: string;
            severityNumber?: number;
            attributes?: KeyValue[];
          }[];
        }[];
      }[];
    };
    return payload.resourceLogs.flatMap((resourceLog) =>
      resourceLog.scopeLogs.flatMap((scope) =>
        scope.logRecords.map((record) => ({
          resource: flatten(resourceLog.resource.attributes),
          body: record.body?.stringValue,
          severityText: record.severityText,
          severityNumber: record.severityNumber,
          attributes: flatten(record.attributes),
        })),
      ),
    );
  });
}

const originalLogger = { ...getLoggerSettings() };
const running: LogExport[] = [];
const collectors: FakeCollector[] = [];
const savedEnv = { ...process.env };

afterEach(async () => {
  for (const exportRun of running.splice(0)) await exportRun.stop();
  for (const collector of collectors.splice(0)) await collector.close();
  configureLogger(originalLogger);
  process.env = { ...savedEnv };
});

async function collector(): Promise<FakeCollector> {
  const started = await startCollector();
  collectors.push(started);
  return started;
}

function quietLogger(level: "info" | "warn" = "info") {
  const lines: string[] = [];
  configureLogger({ level, pretty: false, write: (_level, line) => lines.push(line) });
  return lines;
}

describe("otlpLogPlan", () => {
  it("is off without an endpoint, and says nothing", () => {
    expect(otlpLogPlan({})).toEqual({ plan: null, reason: null });
  });

  it("adds /v1/logs to the base endpoint, and prefers the logs endpoint as given", () => {
    expect(otlpLogPlan({ OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector:4318/" })).toEqual({
      plan: { url: "http://collector:4318/v1/logs", protocol: "http/protobuf" },
    });
    expect(
      otlpLogPlan({
        OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector:4318",
        OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: "https://logs.example.com/ingest",
        OTEL_EXPORTER_OTLP_PROTOCOL: "http/json",
      }),
    ).toEqual({ plan: { url: "https://logs.example.com/ingest", protocol: "http/json" } });
  });

  it("stays off, with the reason, for OTEL_LOGS_EXPORTER=none, gRPC, or a bad URL", () => {
    const endpoint = { OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector:4318" };
    expect(otlpLogPlan({ ...endpoint, OTEL_LOGS_EXPORTER: "none" })).toEqual({
      plan: null,
      reason: "OTEL_LOGS_EXPORTER is none, so no logs are exported.",
    });
    expect(otlpLogPlan({ ...endpoint, OTEL_EXPORTER_OTLP_LOGS_PROTOCOL: "grpc" })).toEqual({
      plan: null,
      reason: "OTLP protocol grpc is not supported; use http/protobuf or http/json.",
    });
    expect(otlpLogPlan({ OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: "collector:4318" })).toEqual({
      plan: null,
      reason: 'The OTLP logs endpoint "collector:4318" is not an http:// or https:// URL.',
    });
  });
});

describe("log export", () => {
  it("ships logged records with level, attributes, error and request id", async () => {
    const collected = await collector();
    quietLogger("info");
    const exportRun = startLogExport(
      { url: `${collected.url}/v1/logs`, protocol: "http/json" },
      { serviceName: "groot-test" },
    );
    running.push(exportRun);

    logger.debug("below the level is not exported");
    runWithRequestContext({ requestId: "req-42" }, () => {
      logger.info({ userId: 7, tags: ["a"] }, "signed in");
    });
    logger.error({ err: new TypeError("bad input") }, "request failed");
    await exportRun.flush();

    expect(collected.requests[0]?.path).toBe("/v1/logs");
    const logs = jsonLogs(collected.requests);
    expect(logs.map((log) => log.body)).toEqual(["signed in", "request failed"]);
    expect(logs[0]).toMatchObject({
      resource: { "service.name": "groot-test" },
      severityText: "INFO",
      severityNumber: 9,
      attributes: { userId: 7, tags: '["a"]', requestId: "req-42" },
    });
    expect(logs[1]).toMatchObject({
      severityText: "ERROR",
      severityNumber: 17,
      attributes: { "exception.type": "TypeError", "exception.message": "bad input" },
    });
  });

  it("sends protobuf by default, with the OTEL_* headers and service name", async () => {
    const collected = await collector();
    quietLogger();
    process.env.OTEL_EXPORTER_OTLP_HEADERS = "x-api-key=k123";
    process.env.OTEL_SERVICE_NAME = "from-env";
    const exportRun = startLogExportFromEnv({ OTEL_EXPORTER_OTLP_ENDPOINT: collected.url });
    expect(exportRun).not.toBeNull();
    running.push(exportRun!);

    logger.info("hello");
    await exportRun!.flush();

    const request = collected.requests.at(-1)!;
    expect(request.path).toBe("/v1/logs");
    expect(request.headers["content-type"]).toBe("application/x-protobuf");
    expect(request.headers["x-api-key"]).toBe("k123");
    expect(request.body.includes(Buffer.from("from-env"))).toBe(true);
    expect(request.body.includes(Buffer.from("hello"))).toBe(true);
  });

  it("stops exporting once stopped", async () => {
    const collected = await collector();
    quietLogger();
    const exportRun = startLogExport(
      { url: `${collected.url}/v1/logs`, protocol: "http/json" },
      { serviceName: "groot-test" },
    );
    logger.info("before");
    await exportRun.stop();
    logger.info("after");
    expect(jsonLogs(collected.requests).map((log) => log.body)).toEqual(["before"]);
  });

  it("never throws into the app when the collector is down", async () => {
    const down = await startCollector();
    await down.close();
    const lines = quietLogger();
    const exportRun = startLogExport(
      { url: `${down.url}/v1/logs`, protocol: "http/json" },
      { serviceName: "groot-test", exportTimeoutMillis: 500 },
    );
    running.push(exportRun);
    expect(() => logger.info("still logs")).not.toThrow();
    await exportRun.flush();
    expect(lines.some((line) => line.includes("still logs"))).toBe(true);
  });

  it("warns and stays off when the environment asks for an unsupported exporter", () => {
    const lines = quietLogger("warn");
    expect(
      startLogExportFromEnv({
        OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector:4318",
        OTEL_LOGS_EXPORTER: "console",
      }),
    ).toBeNull();
    expect(lines.join("\n")).toContain("OTEL_LOGS_EXPORTER is console; only otlp is supported.");
  });
});

type LogRecordExporter = Parameters<typeof withBackoff>[0];
type ExportResult = Parameters<Parameters<LogRecordExporter["export"]>[1]>[0];
/** OTel's ExportResultCode. */
const SUCCESS = 0;
const FAILED = 1;

describe("withBackoff", () => {
  it("drops batches without calling the collector while backing off, doubling the wait", () => {
    let now = 0;
    let calls = 0;
    let fail = true;
    const inner: LogRecordExporter = {
      export(_logs, done) {
        calls += 1;
        done({ code: fail ? FAILED : SUCCESS });
      },
      forceFlush: () => Promise.resolve(),
      shutdown: () => Promise.resolve(),
    };
    const exporter = withBackoff(inner, () => now);
    const send = () => {
      let result: ExportResult | undefined;
      exporter.export([], (r) => (result = r));
      return result!.code;
    };

    expect(send()).toBe(FAILED); // failure 1: wait 1 s
    expect(calls).toBe(1);
    now = 999;
    expect(send()).toBe(FAILED);
    expect(calls).toBe(1); // dropped without a call
    now = 1000;
    send(); // failure 2: wait 2 s
    expect(calls).toBe(2);
    now = 2999;
    send();
    expect(calls).toBe(2);
    now = 3000;
    fail = false;
    expect(send()).toBe(SUCCESS);
    now = 3001;
    expect(send()).toBe(SUCCESS); // success resets the wait
    expect(calls).toBe(4);
  });
});
