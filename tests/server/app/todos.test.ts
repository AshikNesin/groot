import { describe, expect, expectTypeOf, it, vi } from "vite-plus/test";
import { eq, sql } from "drizzle-orm";
import type { Todo as TodoRow } from "../../../apps/web/src/server/db/schema";
import { todos } from "../../../apps/web/src/server/db/schema";
import type { Todo } from "../../../apps/web/src/server/api/todo/todo.schema";
import { db } from "@groot/core/database";
import { api, createTestApp, signIn } from "../helpers";

const app = createTestApp();

/** A row as JSON carries it: a `Date` becomes an ISO string, or `null` when it cannot be read. */
type Json<T> = T extends Date ? string | null : T;
type OverJson<Row> = { [K in keyof Row]: Json<Row[K]> };

describe("todos API", () => {
  it("publishes a wire type that matches the table", () => {
    expectTypeOf<Todo>().toEqualTypeOf<OverJson<TodoRow>>();
  });

  it("supports the CRUD cycle", async () => {
    const { token } = await signIn(app);

    const created = await api<Todo>(app, "/api/v1/todos", {
      method: "POST",
      json: { title: "Write tests" },
      token,
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ title: "Write tests", completed: false });
    const id = created.body.data!.id;

    const list = await api<Todo[]>(app, "/api/v1/todos", { token });
    expect(list.body.data?.map((t) => t.id)).toContain(id);

    const updated = await api<Todo>(app, `/api/v1/todos/${id}`, {
      method: "PUT",
      json: { completed: true },
      token,
    });
    expect(updated.body.data).toMatchObject({ id, title: "Write tests", completed: true });

    expect((await api(app, `/api/v1/todos/${id}`, { token })).body.data).toMatchObject({
      id,
      completed: true,
    });

    expect((await api(app, `/api/v1/todos/${id}`, { method: "DELETE", token })).status).toBe(204);
    expect((await api(app, `/api/v1/todos/${id}`, { token })).status).toBe(404);
  });

  it("lists a todo whose dates cannot be read, and the todos beside it", async () => {
    const { token } = await signIn(app);
    // SQLite keeps text in an integer column, so an import can leave a date like this.
    const [{ id }] = await db
      .insert(todos)
      .values({ title: "Imported", createdAt: sql`'soon'`, updatedAt: sql`'soon'` })
      .returning({ id: todos.id });
    const { body } = await api<Todo>(app, "/api/v1/todos", {
      method: "POST",
      json: { title: "Beside it" },
      token,
    });

    const list = await api<Todo[]>(app, "/api/v1/todos", { token });
    expect(list.status).toBe(200);
    expect(list.body.data).toContainEqual(body.data);
    expect(list.body.data).toContainEqual({
      id,
      title: "Imported",
      completed: false,
      completedAt: null,
      createdAt: null,
      updatedAt: null,
    });
  });

  it("answers 404, not a 200 with no data, when a todo is deleted as it is updated", async () => {
    // Update checks that the todo exists, then writes. Another request can
    // delete it in between, and the write then changes no row.
    const { token } = await signIn(app);
    const { id } = (
      await api<Todo>(app, "/api/v1/todos", {
        method: "POST",
        json: { title: "Raced" },
        token,
      })
    ).body.data!;

    // Remove the row just before the update's UPDATE statement runs.
    const realUpdate = db.update.bind(db);
    const updateSpy = vi.spyOn(db, "update");
    updateSpy.mockImplementation(((table: Parameters<typeof db.update>[0]) => {
      const statement = realUpdate(table);
      if (table === todos) db.delete(todos).where(eq(todos.id, id)).run();
      return statement;
    }) as typeof db.update);

    try {
      const res = await api(app, `/api/v1/todos/${id}`, {
        method: "PUT",
        json: { completed: true },
        token,
      });
      expect(res.status).toBe(404);
      expect(res.body).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
    } finally {
      updateSpy.mockRestore();
    }
  });

  it("stamps completedAt when done, keeps it across edits, clears it on reopen", async () => {
    const { token } = await signIn(app);
    const created = await api<Todo>(app, "/api/v1/todos", {
      method: "POST",
      json: { title: "Ship it" },
      token,
    });
    expect(created.body.data?.completedAt).toBeNull();
    const id = created.body.data!.id;
    const put = (json: object) =>
      api<Todo>(app, `/api/v1/todos/${id}`, { method: "PUT", json, token });

    const done = (await put({ completed: true })).body.data!;
    expect(done.completedAt).toEqual(expect.any(String));

    const renamed = (await put({ title: "Ship it now" })).body.data!;
    expect(renamed.completedAt).toBe(done.completedAt);
    const doneAgain = (await put({ completed: true })).body.data!;
    expect(doneAgain.completedAt).toBe(done.completedAt);

    expect((await put({ completed: false })).body.data?.completedAt).toBeNull();

    const createdDone = await api<Todo>(app, "/api/v1/todos", {
      method: "POST",
      json: { title: "Already done", completed: true },
      token,
    });
    expect(createdDone.body.data?.completedAt).toEqual(expect.any(String));
  });

  it("validates ids and payloads", async () => {
    const { token } = await signIn(app);
    expect((await api(app, "/api/v1/todos/abc", { token })).status).toBe(400);
    expect((await api(app, "/api/v1/todos/0", { token })).status).toBe(400);
    const invalid = await api(app, "/api/v1/todos", { method: "POST", json: { title: "" }, token });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error?.details).toMatchObject({ title: [expect.any(String)] });

    const { body } = await api<Todo>(app, "/api/v1/todos", {
      method: "POST",
      json: { title: "Unchanged" },
      token,
    });
    for (const json of [{}, { done: true }]) {
      const nothing = await api(app, `/api/v1/todos/${body.data!.id}`, {
        method: "PUT",
        json,
        token,
      });
      expect(nothing.status).toBe(400);
      expect(nothing.body.error?.code).toBe("VALIDATION_ERROR");
    }
  });
});
