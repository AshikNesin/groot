/**
 * @vitest-environment jsdom
 */
import { useState, type ReactNode } from "react";
import { focusManager, keepPreviousData } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { apiClient } from "@groot/shell/lib/api";
import { createShellQueryClient, ShellQueryProvider } from "@groot/shell/lib/query-client";
import { QueryView, usePageQuery } from "@groot/shell/lib/query-view";

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.unstubAllGlobals();
});

const wrap = (page: ReactNode) =>
  render(
    <ShellQueryProvider client={createShellQueryClient({ queries: { retry: false } })}>
      {page}
    </ShellQueryProvider>,
  );

/** Holds what was typed, as an editor over a list does. */
function Editor({ names }: { names: string[] }) {
  const [draft, setDraft] = useState("");
  return (
    <>
      <input aria-label="Draft" value={draft} onChange={(e) => setDraft(e.target.value)} />
      <p>{names.length === 0 ? "No names" : names.join(", ")}</p>
    </>
  );
}

function Names() {
  const names = usePageQuery({
    queryKey: ["names"],
    queryFn: () => apiClient.get<string[]>("/names"),
    staleTime: 0,
  });
  const editor = (list: string[]) => <Editor names={list} />;
  return (
    <>
      <button type="button" onClick={() => void names.refetch()}>
        Refresh
      </button>
      <QueryView query={names} loading={<p>Loading</p>} subject="names" empty={editor([])}>
        {editor}
      </QueryView>
    </>
  );
}

it("keeps loaded data, and the edits over it, when a refresh fails, and says so", async () => {
  let answer = () => Response.json({ success: true, data: [] as string[] });
  vi.stubGlobal("fetch", async () => answer());
  const user = userEvent.setup();
  wrap(<Names />);
  expect(screen.getByText("Loading")).toBeInTheDocument();
  await screen.findByText("No names");
  await user.type(screen.getByLabelText("Draft"), "half a thought");

  answer = () => Response.json({ success: true, data: ["ada"] });
  await user.click(screen.getByRole("button", { name: "Refresh" }));
  await screen.findByText("ada");

  answer = () =>
    Response.json(
      { success: false, error: { code: "FAILED", message: "The database is locked" } },
      { status: 500 },
    );
  await user.click(screen.getByRole("button", { name: "Refresh" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn’t refresh names. The database is locked",
  );
  expect(screen.getByText("ada")).toBeInTheDocument();

  answer = () => Response.json({ success: true, data: ["ada", "grace"] });
  await user.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText("ada, grace");
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  expect(screen.getByLabelText("Draft")).toHaveValue("half a thought");
});

describe.each([
  ["the first load", []],
  ["a refresh of loaded data", [Response.json({ success: true, data: ["ada"] })]],
])("Retry after %s failed", (_, loaded) => {
  const locked = () =>
    Response.json(
      { success: false, error: { code: "FAILED", message: "The database is locked" } },
      { status: 500 },
    );

  /** The page after a failure, with every later request held until `answer`. */
  async function failedPage() {
    const held: ((response: Response) => void)[] = [];
    const ready = [...loaded.map((response) => response.clone()), locked()];
    vi.stubGlobal("fetch", () => {
      const next = ready.shift();
      if (next) return Promise.resolve(next);
      return new Promise<Response>((resolve) => held.push(resolve));
    });
    const user = userEvent.setup();
    wrap(<Names />);
    if (loaded.length > 0) {
      await screen.findByText("ada");
      await user.click(screen.getByRole("button", { name: "Refresh" }));
    }
    const retry = await screen.findByRole("button", { name: "Retry" });
    const answer = async (response: Response) => {
      await act(async () => held.shift()!(response));
      await waitFor(() => expect(held).toHaveLength(0));
    };
    return { user, retry, held, answer };
  }

  it("stays enabled and focused while the page refetches by itself", async () => {
    const { retry, held, answer } = await failedPage();
    retry.focus();

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(held).toHaveLength(1));
    expect(retry).toHaveFocus();
    expect(retry).toBeEnabled();
    expect(retry).not.toHaveAttribute("aria-disabled", "true");

    await answer(locked());
    expect(retry).toHaveFocus();
    expect(screen.getByText(/The database is locked/)).toBeInTheDocument();
  });

  it("is busy but keeps focus until the retry it started is answered", async () => {
    const { user, retry, held, answer } = await failedPage();
    await user.click(retry);
    await user.keyboard("{Enter}");
    expect(held).toHaveLength(1);
    expect(retry).toHaveFocus();
    expect(retry).toHaveAttribute("aria-disabled", "true");

    await answer(locked());
    await waitFor(() => expect(retry).toHaveAttribute("aria-disabled", "false"));
    expect(retry).toHaveFocus();

    await user.keyboard("{Enter}");
    await answer(Response.json({ success: true, data: ["grace"] }));
    await screen.findByText("grace");
    expect(screen.queryByText(/The database is locked/)).not.toBeInTheDocument();
  });
});

it("keeps one page's failure on screen while it refetches, and only on that page", async () => {
  const pending = new Promise<Response>(() => {});
  const answers: Record<string, () => Response | Promise<Response>> = {
    "/api/v1/names?page=1": () => Response.json({ success: true, data: ["ada"] }),
    "/api/v1/names?page=2": () =>
      Response.json(
        { success: false, error: { code: "FAILED", message: "The database is locked" } },
        { status: 500 },
      ),
    "/api/v1/names?page=3": () => pending,
  };
  let requests: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    requests.push(url);
    return answers[url]!();
  });
  function Paged() {
    const [page, setPage] = useState(1);
    const names = usePageQuery({
      queryKey: ["names", page],
      queryFn: () => apiClient.get<string[]>("/names", { page }),
      placeholderData: keepPreviousData,
      staleTime: 0,
    });
    return (
      <>
        <button type="button" onClick={() => setPage(page + 1)}>
          Next
        </button>
        <QueryView query={names} subject="names" loading={<p>Loading</p>} empty={null}>
          {(list) => list.join()}
        </QueryView>
      </>
    );
  }
  const user = userEvent.setup();
  wrap(<Paged />);
  await screen.findByText("ada");
  await user.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("Couldn’t load names");

  requests = [];
  answers["/api/v1/names?page=2"] = () => pending;
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await waitFor(() => expect(requests).toEqual(["/api/v1/names?page=2"]));
  expect(screen.getByText("Couldn’t load names")).toBeInTheDocument();
  expect(screen.queryByText("ada")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("ada");
  expect(screen.queryByText("Couldn’t load names")).not.toBeInTheDocument();
});

it("keeps the data when a proxy answers 404 for an app that is restarting", async () => {
  let answer = () => Response.json({ success: true, data: ["ada"] });
  vi.stubGlobal("fetch", async () => answer());
  const user = userEvent.setup();
  wrap(<Names />);
  await screen.findByText("ada");

  answer = () => new Response("404 page not found", { status: 404 });
  await user.click(screen.getByRole("button", { name: "Refresh" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t refresh names");
  expect(screen.getByText("ada")).toBeInTheDocument();

  answer = () =>
    Response.json(
      { success: false, error: { code: "FORBIDDEN", message: "Names are private now" } },
      { status: 403 },
    );
  await user.click(screen.getByRole("button", { name: "Refresh" }));
  await screen.findByText("Names are private now");
  expect(screen.queryByText("ada")).not.toBeInTheDocument();
});

it("loads even when an untyped object spread into the options disables the query", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ success: true, data: ["ada"] }));
  const untyped: object = { enabled: false, subscribed: false, networkMode: "online" };
  function Page() {
    const names = usePageQuery({
      queryKey: ["names"],
      queryFn: () => apiClient.get<string[]>("/names"),
      ...untyped,
    });
    return (
      <QueryView query={names} subject="names" loading={<p>Loading</p>} empty={null}>
        {(list) => list.join()}
      </QueryView>
    );
  }
  wrap(<Page />);
  await screen.findByText("ada");
});

// Type pins, checked by `pnpm typecheck`; nothing calls this. Each has one
// mistake: the lines without a comment show that the rest of it compiles.
export function TypePins() {
  const key = { queryKey: ["names"], queryFn: async () => ["ada"] };
  const names = usePageQuery({ ...key, placeholderData: keepPreviousData, staleTime: 0 });
  const count = usePageQuery({ queryKey: ["count"], queryFn: async () => 1 });

  // @ts-expect-error a failed or loading query cannot be read as an empty list
  const { data = [] } = names;
  // @ts-expect-error nor through `??`
  const list = names.data ?? [];
  // @ts-expect-error a disabled query would show as loading forever
  usePageQuery({ ...key, enabled: false });
  const disabled = { ...key, enabled: false };
  // @ts-expect-error nor through a variable
  usePageQuery(disabled);
  // @ts-expect-error a query that does not listen would show as loading forever
  usePageQuery({ ...key, subscribed: false });
  // @ts-expect-error made-up data would show as a loaded empty list
  usePageQuery({ ...key, initialData: [] });
  // @ts-expect-error so would made-up data shown while loading
  usePageQuery({ ...key, placeholderData: [] });
  // @ts-expect-error also from a function
  usePageQuery({ ...key, placeholderData: () => [] });
  // @ts-expect-error offline, a paused request would show as loading
  usePageQuery({ ...key, networkMode: "online" });
  // @ts-expect-error a thrown failure would blank the page
  usePageQuery({ ...key, throwOnError: true });

  const show = () => null;
  const box = <p>Loading</p>;
  return (
    <>
      {data.length + list.length}
      <QueryView query={count} subject="the count" loading={box} children={show} />
      <QueryView query={names} subject="names" loading={box} empty={null} children={show} />
      {/* @ts-expect-error the loading state is required */}
      <QueryView query={count} subject="the count" children={show} />
      {/* @ts-expect-error so is what a failure names */}
      <QueryView query={count} loading={box} children={show} />
      {/* @ts-expect-error a failure cannot render nothing */}
      <QueryView query={count} subject="a" loading={box} error={() => null} children={show} />
      {/* @ts-expect-error a list also says what an empty one looks like */}
      <QueryView query={names} subject="names" loading={box} children={show} />
    </>
  );
}
