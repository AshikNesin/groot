/**
 * @vitest-environment jsdom
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { GrootUIProvider } from "@groot/ui/provider";
import { OFFLINE_MESSAGE } from "@groot/shell/lib/feedback";
import { createShellQueryClient, ShellQueryProvider } from "@groot/shell/lib/query-client";
import { Todos } from "../../apps/web/src/client/pages/todo/Todos";
import type { Todo } from "../../apps/web/src/server/api/todo/todo.schema";
import { FIXED_NOW } from "../test-clock";

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderTodos() {
  return render(
    <ShellQueryProvider client={createShellQueryClient({ queries: { retry: false } })}>
      <GrootUIProvider>
        <MemoryRouter>
          <NuqsTestingAdapter hasMemory>
            <Todos />
          </NuqsTestingAdapter>
        </MemoryRouter>
      </GrootUIProvider>
    </ShellQueryProvider>,
  );
}

function todo(id: number, completed = false): Todo {
  const at = new Date(Date.parse(FIXED_NOW) + id * 1000).toISOString();
  return {
    id,
    title: `Todo ${id}`,
    completed,
    completedAt: completed ? at : null,
    createdAt: at,
    updatedAt: at,
  };
}

it("says that the todos did not load, with no made-up counts, and retries", async () => {
  const locked = { code: "FAILED", message: "The database is locked" };
  const answer = vi.fn(async () =>
    Response.json({ success: false, error: locked }, { status: 500 }),
  );
  vi.stubGlobal("fetch", answer);
  render(
    <ShellQueryProvider client={createShellQueryClient({ queries: { retry: false } })}>
      <GrootUIProvider>
        <MemoryRouter>
          <NuqsTestingAdapter hasMemory>
            <Todos />
          </NuqsTestingAdapter>
        </MemoryRouter>
      </GrootUIProvider>
    </ShellQueryProvider>,
  );
  const user = userEvent.setup();
  await screen.findByText(locked.message);
  await screen.findByText("Couldn’t load todos");
  expect(screen.queryByText("0 total")).not.toBeInTheDocument();

  answer.mockRejectedValue(new TypeError("Failed to fetch"));
  await user.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText(OFFLINE_MESSAGE);

  answer.mockImplementation(async () => Response.json({ success: true, data: [] }));
  await user.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText("No todos yet");
  expect(screen.queryByText("Couldn’t load todos")).not.toBeInTheDocument();
});

it("renders only the rows in view for a huge list", async () => {
  const todos = Array.from({ length: 500 }, (_, id) => todo(id));
  vi.stubGlobal("fetch", async () => Response.json({ success: true, data: todos }));
  renderTodos();

  await screen.findByText("Todo 0");
  const rows = screen.getAllByRole("listitem");
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.length).toBeLessThan(100);
  expect(screen.queryByText("Todo 499")).not.toBeInTheDocument();
  expect(screen.getByText("500 total")).toBeInTheDocument();
});

it("updates a todo in place without refetching the whole list", async () => {
  let list = [todo(1), todo(2), todo(3)];
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url}`);
    if (method === "GET") return Response.json({ success: true, data: list });
    if (method === "PUT") {
      const id = Number(url.split("/").pop());
      const body = JSON.parse(String(init?.body)) as { completed?: boolean };
      const updated = { ...list.find((item) => item.id === id)!, ...body };
      list = list.map((item) => (item.id === id ? updated : item));
      return Response.json({ success: true, data: updated });
    }
    return new Response(null, { status: 404 });
  });
  renderTodos();
  const user = userEvent.setup();

  await screen.findByText("Todo 1");
  await user.click(screen.getByRole("checkbox", { name: "Mark Todo 1 as done" }));
  await waitFor(() =>
    expect(screen.getByRole("checkbox", { name: "Mark Todo 1 as pending" })).toBeChecked(),
  );
  expect(calls.filter((call) => call.startsWith("GET "))).toHaveLength(1);
  expect(calls.filter((call) => call.startsWith("PUT "))).toHaveLength(1);
  // One done out of three: the summary follows the row without a refetch.
  expect(screen.getByText("1 done")).toBeInTheDocument();
});
