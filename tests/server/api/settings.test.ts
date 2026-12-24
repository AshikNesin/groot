import { describe, expect, it } from "vite-plus/test";
import { createNamespaceKv } from "@groot/core/kv";
import { configureLogger, getLoggerSettings, type LogRecord } from "@groot/core/logger";
import { api, signIn } from "./client";
import { createTestApp } from "./kit-app";

const app = createTestApp();

describe("settings API", () => {
  it("upserts, lists, reads and deletes settings", async () => {
    const { token } = await signIn(app);

    const put = await api(app, "/api/v1/settings/theme", {
      method: "PUT",
      json: { value: { mode: "dark" }, metadata: { description: "UI theme" } },
      token,
    });
    expect(put.status).toBe(200);
    expect(put.body.data).toMatchObject({
      key: "theme",
      value: { mode: "dark" },
      metadata: { description: "UI theme" },
    });

    await api(app, "/api/v1/settings/limit", { method: "PUT", json: { value: 10 }, token });

    const all = await api<Array<{ key: string }>>(app, "/api/v1/settings", { token });
    expect(all.body.data?.map((s) => s.key).sort()).toEqual(["limit", "theme"]);

    const one = await api(app, "/api/v1/settings/theme", { token });
    expect(one.body.data).toMatchObject({ key: "theme", value: { mode: "dark" } });

    expect((await api(app, "/api/v1/settings/theme", { method: "DELETE", token })).status).toBe(
      204,
    );
    expect((await api(app, "/api/v1/settings/theme", { token })).status).toBe(404);
    expect((await api(app, "/api/v1/settings/theme", { method: "DELETE", token })).status).toBe(
      404,
    );
  });

  it("creates a setting once and refuses an existing key without touching it", async () => {
    const { token } = await signIn(app);

    const created = await api(app, "/api/v1/settings", {
      method: "POST",
      json: { key: "flags", value: { beta: true }, metadata: { description: "Feature flags" } },
      token,
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ key: "flags", value: { beta: true } });

    const again = await api(app, "/api/v1/settings", {
      method: "POST",
      json: { key: "flags", value: {} },
      token,
    });
    expect(again.status).toBe(409);
    const kept = await api(app, "/api/v1/settings/flags", { token });
    expect(kept.body.data).toMatchObject({ value: { beta: true } });

    // PUT keeps its upsert semantics for saving.
    const saved = await api(app, "/api/v1/settings/flags", {
      method: "PUT",
      json: { value: { beta: false } },
      token,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toMatchObject({ value: { beta: false } });
  });

  it("lists the good settings past malformed rows, and logs each bad one by key", async () => {
    const { token } = await signIn(app);
    const rows = createNamespaceKv("APP_SETTING");
    await rows.clear();
    await api(app, "/api/v1/settings/good", { method: "PUT", json: { value: 1 }, token });
    // Rows that other code wrote, without the settings service.
    await rows.set("null-metadata", { value: 2, metadata: null });
    await rows.set("no-date", { value: "secret", metadata: {} });
    await rows.set("extra-field", { value: 3, note: "not declared" });
    await rows.set("bare-text", "secret");
    await rows.set("bare-list", ["secret"]);
    await rows.set("bare-number", 7);

    const logged: LogRecord[] = [];
    const original = { ...getLoggerSettings() };
    configureLogger({ level: "error", write: (_level, _line, record) => logged.push(record) });
    const all = await api<Array<{ key: string }>>(app, "/api/v1/settings", { token });
    configureLogger(original);

    expect(all.status).toBe(200);
    expect(all.body.data?.map((s) => s.key).sort()).toEqual(["extra-field", "good"]);
    expect(logged.map((record) => record.key).sort()).toEqual([
      "bare-list",
      "bare-number",
      "bare-text",
      "no-date",
      "null-metadata",
    ]);
    expect(JSON.stringify(logged)).not.toContain("secret");

    // A row the list shows can be read on its own too.
    const one = await api(app, "/api/v1/settings/extra-field", { token });
    expect(one.body.data).toEqual({ key: "extra-field", value: 3 });
    // And one it leaves out is not answered as a setting with no value.
    const bare = await api(app, "/api/v1/settings/bare-text", { token });
    expect(bare.status).toBe(500);
    expect(JSON.stringify(bare.body)).not.toContain("secret");
  });
});
