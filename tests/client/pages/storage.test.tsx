/**
 * @vitest-environment jsdom
 */
import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { MemoryRouter } from "react-router-dom";
import { GrootUIProvider } from "@groot/ui/provider";
import { createShellQueryClient, ShellQueryProvider } from "@groot/shell/lib/query-client";
import { Storage } from "@groot/shell/pages/storage/Storage";
import {
  storageKeys,
  useDeleteFiles,
  useStorageFiles,
  type StorageFile as FileInfo,
} from "@groot/shell/pages/storage/hooks/useStorage";
import { FIXED_NOW } from "../../test-clock";

/** The fake server's objects: key → bytes. Folders are key prefixes, as on an object store. */
let objects: Map<string, string>;
/** The content type the fake server stores per key (default `text/plain`). */
let contentTypes: Map<string, string>;
/** Every request the page sent, as "METHOD path". */
let requests: string[];
/** Keys whose modification time the fake store does not know (an adapter may omit it). */
let undated: Set<string>;

function listing(folder: string): FileInfo[] {
  const folders = new Set<string>();
  const files: FileInfo[] = [];
  for (const [key, body] of objects) {
    if (!key.startsWith(folder)) continue;
    const rest = key.slice(folder.length);
    const slash = rest.indexOf("/");
    if (slash >= 0) folders.add(rest.slice(0, slash));
    else {
      files.push({
        key,
        name: rest,
        size: body.length,
        lastModified: undated.has(key) ? null : new Date(FIXED_NOW).toISOString(),
        isDirectory: false,
      });
    }
  }
  const dirs = [...folders].sort().map((name) => ({
    key: `${folder}${name}/`,
    name,
    size: 0,
    lastModified: null,
    isDirectory: true,
  }));
  return [...dirs, ...files.sort((a, b) => a.name.localeCompare(b.name))];
}

const json = (data: unknown) =>
  new Response(JSON.stringify({ success: true, data }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  const method = init.method ?? "GET";
  const path = url.pathname.replace(/^\/api\/v1/, "");
  requests.push(`${method} ${path}`);
  if (method === "GET" && path === "/storage/files") {
    if (listError) return listError;
    return json(listing(url.searchParams.get("folder") ?? ""));
  }
  if (method === "DELETE" && path === "/storage/files") {
    const { filePaths } = JSON.parse(String(init.body)) as { filePaths: string[] };
    for (const key of filePaths) objects.delete(key);
    return new Response(null, { status: 204 });
  }
  if (method === "GET" && path === "/storage/files/download") {
    const key = url.searchParams.get("filePath") ?? "";
    const body = objects.get(key);
    if (body === undefined) return new Response("not found", { status: 404 });
    const contentType = contentTypes.get(key) ?? "text/plain";
    // As the real route does: active content is an attachment, never inline.
    const active = /html|svg|xml|javascript/i.test(contentType);
    return new Response(body, {
      status: 200,
      headers: {
        "content-type": contentType,
        "content-disposition": `${active ? "attachment" : "inline"}; filename=x`,
      },
    });
  }
  if (method === "GET" && path === "/storage/folders/download") {
    const folder = url.searchParams.get("folderPath") ?? "";
    if (folderError) return folderError;
    if (![...objects.keys()].some((key) => key.startsWith(folder))) {
      return errorResponse(404, "NOT_FOUND", `Folder not found: ${folder}`);
    }
    return new Response("PK", { status: 200, headers: { "content-type": "application/zip" } });
  }
  return new Response("not found", { status: 404 });
}

/** The error envelope the API sends. */
const errorResponse = (status: number, code: string, message: string) =>
  new Response(JSON.stringify({ success: false, error: { code, message } }), {
    status,
    headers: { "content-type": "application/json" },
  });

/** When set, the folder ZIP route answers with this instead. */
let folderError: Response | null = null;
let listError: Response | null = null;

function renderStorage(search = "") {
  const client = createShellQueryClient({ queries: { retry: false } });
  // `searchParams` stands in for the URL: re-rendering with another value is
  // a navigation from outside the page (the sidebar or ⌘K "Storage" link
  // resets `?path` while the page stays mounted).
  const tree = (searchParams: string) => (
    <ShellQueryProvider client={client}>
      <GrootUIProvider>
        {/* Shell pages render inside the app's router; a PageLayout may navigate. */}
        <MemoryRouter>
          <NuqsTestingAdapter searchParams={searchParams} hasMemory>
            <Storage />
          </NuqsTestingAdapter>
        </MemoryRouter>
      </GrootUIProvider>
    </ShellQueryProvider>
  );
  const view = render(tree(search));
  return { navigate: (searchParams: string) => view.rerender(tree(searchParams)) };
}

/** The desktop table row of `name`. */
const rowOf = (name: string) =>
  screen.getAllByRole("row").find((row) => within(row).queryByText(name, { exact: true }))!;

/** The mobile card (list item) of `name`. */
const cardOf = (name: string) =>
  within(screen.getByRole("list", { name: "Files" }))
    .getAllByRole("listitem")
    .find((item) => within(item).queryByText(name, { exact: true }))!;

const buttonNames = (element: HTMLElement) =>
  within(element)
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label") ?? button.textContent)
    .filter((name) => name !== "a.txt" && name !== "docs"); // the name cell's own button

async function select(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(within(rowOf(name)).getByRole("checkbox", { name: `Select ${name}` }));
}

/**
 * Stand in for the browser's blob URLs (jsdom has none): each blob the page
 * turns into a URL is kept, so a test can read the MIME type the browser
 * would give that document.
 */
function captureBlobs(): Blob[] {
  const blobs: Blob[] = [];
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: (blob: Blob) => {
      blobs.push(blob);
      return `blob:http://localhost/${blobs.length}`;
    },
  });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  return blobs;
}

beforeEach(() => {
  folderError = null;
  listError = null;
  objects = new Map([
    ["a/one.txt", "1"],
    ["a/two.txt", "22"],
    ["a/three.txt", "333"],
    ["root.txt", "r"],
  ]);
  requests = [];
  contentTypes = new Map();
  undated = new Set();
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Storage browser", () => {
  it("says the files failed to load instead of showing an empty folder, and retries", async () => {
    listError = errorResponse(500, "INTERNAL", "Storage is down");
    const user = userEvent.setup();
    renderStorage();

    expect(await screen.findByText("Couldn’t load files")).toBeInTheDocument();
    expect(screen.getByText("Storage is down")).toBeInTheDocument();
    expect(screen.queryByText("No files found")).not.toBeInTheDocument();

    listError = null;
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("root.txt", { selector: "td *" });
  });

  it("shows the folder trail only inside a folder", async () => {
    const user = userEvent.setup();
    renderStorage();
    await screen.findByText("root.txt", { selector: "td *" });
    // At the root a trail would be a lone home button to where you already are.
    expect(screen.queryByRole("button", { name: "Go to root folder" })).not.toBeInTheDocument();

    await user.click(within(rowOf("a")).getByRole("button", { name: "a" }));
    await screen.findByText("one.txt", { selector: "td *" });
    await user.click(screen.getByRole("button", { name: "Go to root folder" }));
    await screen.findByText("root.txt", { selector: "td *" });
  });

  it("shows a dash, not 1970, for a file whose date the store does not know", async () => {
    undated.add("root.txt");
    renderStorage();
    await screen.findByText("root.txt", { selector: "td *" });

    const cells = within(rowOf("root.txt")).getAllByRole("cell");
    expect(cells.map((cell) => cell.textContent)).toContain("-");
    expect(rowOf("root.txt")).not.toHaveTextContent("1970");
    expect(cardOf("root.txt")).not.toHaveTextContent("1970");
  });

  it("drops a selection made in another folder, so a path change can never delete it", async () => {
    const user = userEvent.setup();
    const { navigate } = renderStorage("?path=a/");
    await screen.findByText("one.txt", { selector: "td *" });

    await select(user, "one.txt");
    await select(user, "two.txt");
    expect(screen.getByRole("button", { name: "Clear (2)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();

    navigate("");
    await screen.findByText("root.txt", { selector: "td *" });

    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Clear/ })).not.toBeInTheDocument();
    // Coming back does not revive the old picks either.
    await user.click(within(rowOf("a")).getByRole("button", { name: "a" }));
    await screen.findByText("one.txt", { selector: "td *" });
    expect(screen.queryByRole("button", { name: /^Clear/ })).not.toBeInTheDocument();

    expect(requests.filter((r) => r.startsWith("DELETE"))).toEqual([]);
    expect(objects.size).toBe(4);
  });

  it("drops a deleted file from the selection", async () => {
    const user = userEvent.setup();
    renderStorage("?path=a/");
    await screen.findByText("one.txt", { selector: "td *" });

    await select(user, "one.txt");
    await select(user, "two.txt");
    expect(screen.getByRole("button", { name: "Clear (2)" })).toBeInTheDocument();

    await user.click(within(rowOf("one.txt")).getByRole("button", { name: "Delete one.txt" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }),
    );

    await waitFor(() => expect(screen.queryByText("one.txt", { selector: "td *" })).toBeNull());
    expect(screen.getByRole("button", { name: "Clear (1)" })).toBeInTheDocument();
    expect(requests).toContain("DELETE /storage/files");
    expect(objects.has("a/one.txt")).toBe(false);
    expect(objects.has("a/two.txt")).toBe(true);
  });

  it("deletes the selection after confirming, and only it", async () => {
    const user = userEvent.setup();
    renderStorage("?path=a/");
    await screen.findByText("one.txt", { selector: "td *" });

    await select(user, "one.txt");
    await select(user, "three.txt");
    await user.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Delete 2 files?");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(screen.queryByRole("button", { name: /^Clear/ })).toBeNull());
    expect([...objects.keys()].sort()).toEqual(["a/two.txt", "root.txt"]);
  });

  it("gives the mobile card and the desktop row the same actions", async () => {
    objects.set("docs/.keep", "");
    objects.set("a.txt", "x");
    renderStorage();
    await screen.findByText("a.txt", { selector: "td *" });

    for (const name of ["a.txt", "docs"]) {
      const desktop = buttonNames(rowOf(name));
      expect(desktop.length).toBeGreaterThan(0);
      expect(buttonNames(cardOf(name))).toEqual(desktop);
    }
    expect(buttonNames(rowOf("a.txt"))).toEqual([
      "View a.txt",
      "Download a.txt",
      "Rename a.txt",
      "Delete a.txt",
    ]);
    expect(buttonNames(rowOf("docs"))).toEqual([
      "Download folder docs as ZIP",
      "Delete folder docs",
    ]);
  });

  it("asks before deleting a single file, and keeps it when cancelled", async () => {
    const user = userEvent.setup();
    renderStorage();
    await screen.findByText("root.txt", { selector: "td *" });

    await user.click(within(rowOf("root.txt")).getByRole("button", { name: "Delete root.txt" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent('Delete "root.txt"?');
    expect(requests.filter((r) => r.startsWith("DELETE"))).toEqual([]);

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(requests.filter((r) => r.startsWith("DELETE"))).toEqual([]);
    expect(objects.has("root.txt")).toBe(true);
  });
});

it("settles a storage write only once the listing shows it", async () => {
  const client = createShellQueryClient({ queries: { retry: false } });
  const { result } = renderHook(
    () => {
      useStorageFiles("a/"); // keeps the listing mounted, so the delete refetches it
      return { deleteFiles: useDeleteFiles() };
    },
    {
      wrapper: ({ children }) => (
        <ShellQueryProvider client={client}>{children}</ShellQueryProvider>
      ),
    },
  );
  await waitFor(() => expect(client.getQueryData(storageKeys.files("a/"))).toHaveLength(3));

  let listed: FileInfo[] | undefined;
  await act(async () => {
    await result.current.deleteFiles.mutateAsync(["a/one.txt"]);
    listed = client.getQueryData(storageKeys.files("a/"));
  });

  expect(listed?.map((file) => file.name)).toEqual(["three.txt", "two.txt"]);
});

describe("Storage folder download", () => {
  /** Record the links the page clicks instead of navigating jsdom. */
  function captureLinks() {
    const saved: Array<{ href: string; download: string }> = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push({ href: this.href, download: this.download });
    });
    return saved;
  }

  it("saves the ZIP the request returned, named after the folder", async () => {
    // A link to the URL left downloading to the browser, which did nothing for
    // some people; the page saves the bytes it already holds instead.
    const user = userEvent.setup();
    const saved = captureLinks();
    const blobs = captureBlobs();
    renderStorage();
    await screen.findByText("root.txt", { selector: "td *" });

    await user.click(within(rowOf("a")).getByRole("button", { name: "Download folder a as ZIP" }));

    await waitFor(() =>
      expect(saved).toEqual([{ href: "blob:http://localhost/1", download: "a.zip" }]),
    );
    expect(await blobs[0]!.text()).toBe("PK");
    expect(requests.filter((request) => request.includes("folders/download"))).toEqual([
      "GET /storage/folders/download",
    ]);
  });

  it("shows the server's error and saves nothing when the ZIP request fails", async () => {
    // A bare link would make the browser save this JSON as "download.json", with no message.
    folderError = errorResponse(
      429,
      "RATE_LIMIT_EXCEEDED",
      "Too many storage operations from this IP, please try again later.",
    );
    const user = userEvent.setup();
    const saved = captureLinks();
    renderStorage();
    await screen.findByText("root.txt", { selector: "td *" });

    await user.click(within(rowOf("a")).getByRole("button", { name: "Download folder a as ZIP" }));

    expect(
      await screen.findByText("Too many storage operations from this IP, please try again later."),
    ).toBeInTheDocument();
    expect(saved).toEqual([]);
  });
});

describe("Storage view", () => {
  /** Render with a tab for "View" to open, and give back the blobs it turns into URLs. */
  function renderViewable() {
    // jsdom has no window.open; "View" opens a tab and navigates it to a blob URL.
    vi.spyOn(window, "open").mockReturnValue({ location: { href: "" }, close: () => {} } as never);
    renderStorage();
    return captureBlobs();
  }

  it.each([
    ["report.html", "text/html"],
    ["logo.svg", "image/svg+xml"],
    ["feed.xml", "application/xml"],
    ["app.js", "text/javascript"],
  ])("never opens %s as %s, which would run script on the app's origin", async (name, type) => {
    const user = userEvent.setup();
    objects.set(name, "<script>alert(1)</script>");
    contentTypes.set(name, type);
    const blobs = renderViewable();
    await screen.findByText(name, { selector: "td *" });

    await user.click(within(rowOf(name)).getByRole("button", { name: `View ${name}` }));
    await waitFor(() => expect(blobs).toHaveLength(1));

    // A blob URL is same-origin: its type decides whether the browser parses it.
    expect(blobs[0]!.type).not.toMatch(/html|svg|xml|javascript/i);
  });

  it("still opens a text file as text", async () => {
    const user = userEvent.setup();
    const blobs = renderViewable();
    await screen.findByText("root.txt", { selector: "td *" });

    await user.click(within(rowOf("root.txt")).getByRole("button", { name: "View root.txt" }));
    await waitFor(() => expect(blobs).toHaveLength(1));

    expect(blobs[0]!.type).toMatch(/^text\/plain/);
  });
});
