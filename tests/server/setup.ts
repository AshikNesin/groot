/**
 * Vitest setup for server tests: the app's boot sequence against a fresh
 * in-memory SQLite copy per test file (migrated once per worker) and in-memory
 * file storage. `NODE_ENV=test` disables the job queue, so tests drive
 * `runTick()` explicitly; logs are silent.
 */
import { memoryStorage } from "@groot/core/storage/memory";
import { startWebApp } from "../../apps/web/src/server/app";
import { pinClockWhileLoadingAndBeforeEachTest } from "../test-clock";
import { guardFileIsolation } from "./fixtures/file-isolation";
import { closeTestDatabase, freshTestDatabase } from "./fixtures/test-db";
import { boundWaitsByTestTimeout } from "./fixtures/until";

pinClockWhileLoadingAndBeforeEachTest();
boundWaitsByTestTimeout();

process.env.NODE_ENV = "test";

freshTestDatabase((db) =>
  startWebApp({
    env: { ...process.env, NODE_ENV: "test", DATABASE_URL: ":memory:", LOG_LEVEL: "silent" },
    db,
    storage: memoryStorage(),
  }),
);

guardFileIsolation(closeTestDatabase);
