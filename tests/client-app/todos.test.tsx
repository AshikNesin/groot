/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { GrootUIProvider } from "@groot/ui/provider";
import { OFFLINE_MESSAGE } from "@groot/shell/lib/feedback";
import { createShellQueryClient, ShellQueryProvider } from "@groot/shell/lib/query-client";
import { Todos } from "../../apps/web/src/client/pages/todo/Todos";

afterEach(() => {
  vi.unstubAllGlobals();
});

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
