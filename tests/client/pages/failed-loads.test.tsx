/**
 * @vitest-environment jsdom
 */
import type { ReactNode } from "react";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { GrootUIProvider } from "@groot/ui/provider";
import { JobDetail } from "@groot/jobs/client/JobDetail";
import { Jobs } from "@groot/jobs/client/Jobs";
import { AppSettings } from "@groot/shell/components/AppSettings";
import { OFFLINE_MESSAGE } from "@groot/shell/lib/feedback";
import { createShellQueryClient, ShellQueryProvider } from "@groot/shell/lib/query-client";
import { Consent } from "@groot/shell/pages/oauth/Consent";
import { Todos } from "../../../apps/web/src/client/pages/todo/Todos";
import { FIXED_NOW } from "../../test-clock";

const LOCKED = "The database is locked";

/** What a healthy server with no rows answers. */
const EMPTY: Record<string, unknown> = {
  "/settings": [],
  "/todos": [],
  "/jobs": { jobs: [], total: 0 },
  "/jobs/stats": { active: 0, created: 0, failed: 0, completed: 0, cancelled: 0 },
  "/jobs/available": { jobs: [] },
  "/jobs/schedule": [],
};

type Outage = "500" | "404" | "network";
/** The routes that fail, and how. Every other route answers from `answers`. */
let outages: Record<string, Outage>;
let requests: string[];
let answers: Record<string, unknown>;

beforeEach(() => {
  outages = {};
  requests = [];
  answers = { ...EMPTY };
  vi.stubGlobal("fetch", async (url: string) => {
    const path = new URL(url, "http://localhost").pathname.replace("/api/v1", "");
    requests.push(path);
    const outage = outages[path];
    if (outage === "network") throw new TypeError("Failed to fetch");
    if (outage) {
      const error = { code: "FAILED", message: outage === "404" ? `No ${path}` : LOCKED };
      return Response.json({ success: false, error }, { status: Number(outage) });
    }
    return Response.json({ success: true, data: answers[path] });
  });
});

afterEach(() => {
  vi.useRealTimers();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
  vi.unstubAllGlobals();
});

function renderPage(page: ReactNode, path = "/") {
  render(
    <ShellQueryProvider client={createShellQueryClient({ queries: { retry: false } })}>
      <GrootUIProvider>
        <MemoryRouter initialEntries={[path]}>
          <NuqsTestingAdapter hasMemory>{page}</NuqsTestingAdapter>
        </MemoryRouter>
      </GrootUIProvider>
    </ShellQueryProvider>,
  );
  return userEvent.setup();
}

const shown = (text: string | RegExp) => screen.findByText(text);
const hidden = (text: string | RegExp) => expect(screen.queryByText(text)).not.toBeInTheDocument();

describe("a page whose request fails says so, and retries", () => {
  it("Configuration settings", async () => {
    outages = { "/settings": "500" };
    const user = renderPage(<AppSettings />);
    await shown("Couldn’t load settings");
    await shown(LOCKED);
    hidden("No settings yet.");

    outages = { "/settings": "network" };
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await shown(OFFLINE_MESSAGE);
    hidden("No settings yet.");

    outages = {};
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await shown("No settings yet.");
    hidden("Couldn’t load settings");
  });

  it("Todos, with no made-up counts", async () => {
    outages = { "/todos": "500" };
    const user = renderPage(<Todos />);
    await shown(LOCKED);
    await shown("Couldn’t load todos");
    hidden("0 total");

    outages = { "/todos": "network" };
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await shown(OFFLINE_MESSAGE);

    outages = {};
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await shown("No todos yet");
    hidden("Couldn’t load todos");
  });

  it("the jobs list, in words, not a URL", async () => {
    outages = { "/jobs": "network" };
    const user = renderPage(<Jobs />);
    await shown(OFFLINE_MESSAGE);
    await shown("Couldn’t load jobs");
    hidden("No jobs found");

    outages = { "/jobs": "500" };
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await shown(LOCKED);

    outages = {};
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await shown("No jobs found");
  });

  it("the job counts, which used to load forever", async () => {
    outages = { "/jobs/stats": "500" };
    const user = renderPage(<Jobs />);
    await shown(`Couldn’t load the job counts. ${LOCKED}`);

    outages = { "/jobs/stats": "network" };
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await shown(`Couldn’t load the job counts. ${OFFLINE_MESSAGE}`);

    outages = {};
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("button", { name: /Total/ })).toHaveTextContent("0");
    hidden(/Couldn’t load/);
  });

  it("the scheduled jobs, which used to vanish", async () => {
    outages = { "/jobs/schedule": "500" };
    const user = renderPage(<Jobs />);
    await shown(`Couldn’t load the scheduled jobs. ${LOCKED}`);

    outages = { "/jobs/schedule": "network" };
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await shown(`Couldn’t load the scheduled jobs. ${OFFLINE_MESSAGE}`);

    // With no schedules the panel is not there at all.
    outages = {};
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => hidden(/scheduled jobs/i));

    // A failed refresh of the hidden panel still names what failed.
    outages = { "/jobs/schedule": "500" };
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await shown(`Couldn’t refresh the scheduled jobs. ${LOCKED}`);
  });

  it("the queue filter, whose button used to vanish", async () => {
    outages = { "/jobs/available": "500" };
    const user = renderPage(<Jobs />);
    await user.click(await screen.findByRole("button", { name: "Queue" }));
    const menu = within(await screen.findByRole("menu"));
    expect(await menu.findByText(`Couldn’t load the queues. ${LOCKED}`)).toBeInTheDocument();

    outages = { "/jobs/available": "network" };
    await user.click(menu.getByRole("button", { name: "Retry" }));
    expect(
      await menu.findByText(`Couldn’t load the queues. ${OFFLINE_MESSAGE}`),
    ).toBeInTheDocument();

    outages = {};
    await user.click(menu.getByRole("button", { name: "Retry" }));
    expect(await menu.findByText("No queues yet")).toBeInTheDocument();
  });

  it("the job-type picker, whose menu used to open empty", async () => {
    outages = { "/jobs/available": "500" };
    const user = renderPage(<Jobs />);
    await user.click(await screen.findByRole("button", { name: /add job/i }));
    await user.click(await screen.findByLabelText("Job type"));
    const menu = within(await screen.findByRole("menu"));
    expect(await menu.findByText(`Couldn’t load the job types. ${LOCKED}`)).toBeInTheDocument();

    outages = {};
    await user.click(menu.getByRole("button", { name: "Retry" }));
    expect(await menu.findByText("No job types yet")).toBeInTheDocument();
  });
});

describe("only a missing thing is reported as missing", () => {
  const detail = (
    <Routes>
      <Route path="/jobs/:jobId" element={<JobDetail />} />
    </Routes>
  );

  it("a job", async () => {
    outages = { "/jobs/j1": "500" };
    const user = renderPage(detail, "/jobs/j1");
    await shown("Couldn’t load the job");
    await shown(LOCKED);
    hidden(/not found/i);

    outages = { "/jobs/j1": "404" };
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await shown("Job not found");
    await shown("No /jobs/j1");
  });

  it("an app's request to connect", async () => {
    const path = "/mcp/authorizations/r1";
    outages = { [path]: "network" };
    const user = renderPage(<Consent />, "/connect?request=r1");
    await shown("Couldn’t load the request");
    await shown(OFFLINE_MESSAGE);
    hidden("This request is no longer valid");

    outages = { [path]: "404" };
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await shown("This request is no longer valid");
  });
});

/** The person comes back to the tab after longer than any query stays fresh. */
function comeBackLater() {
  vi.setSystemTime(Date.now() + 11 * 60_000);
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

describe("an answer that no longer holds leaves the screen", () => {
  const REQUEST = "/mcp/authorizations/r1";
  const openConsent = async () => {
    answers[REQUEST] = {
      id: "r1",
      client: {
        id: "c1",
        name: "Example Desktop",
        uri: null,
        logoUri: null,
        kind: "metadata-document",
        host: "client.example.com",
      },
      redirectUri: "http://127.0.0.1:1/cb",
      redirectHost: "127.0.0.1:1",
      redirectIsLoopback: true,
      scopes: [{ name: "mcp", description: "Use the tools" }],
    };
    const user = renderPage(<Consent />, "/connect?request=r1");
    await screen.findByRole("button", { name: "Allow" });
    return user;
  };
  const noAllow = () =>
    expect(screen.queryByRole("button", { name: "Allow" })).not.toBeInTheDocument();

  it("a request to connect that expired", async () => {
    await openConsent();
    outages = { [REQUEST]: "404" };
    comeBackLater();
    await shown("This request is no longer valid");
    noAllow();
  });

  it("a request to connect that can no longer be checked", async () => {
    const user = await openConsent();
    outages = { [REQUEST]: "network" };
    comeBackLater();
    await shown("Couldn’t load the request");
    noAllow();

    outages = {};
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("button", { name: "Allow" })).toBeEnabled();
  });

  it("a job deleted while its page is open, which then stops asking for it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(FIXED_NOW) });
    answers["/jobs/j1"] = {
      id: "j1",
      name: "report",
      state: "active",
      data: {},
      createdAt: FIXED_NOW,
      runAt: FIXED_NOW,
      startedAt: FIXED_NOW,
      completedAt: null,
    };
    answers["/jobs/j1/logs"] = [];
    renderPage(
      <Routes>
        <Route path="/jobs/:jobId" element={<JobDetail />} />
      </Routes>,
      "/jobs/j1",
    );
    await screen.findByRole("heading", { name: "report" });

    // The page polls an active job every 2 s.
    outages = { "/jobs/j1": "404" };
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    await shown("Job not found");
    expect(screen.queryByRole("heading", { name: "report" })).not.toBeInTheDocument();

    requests = [];
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(requests).toEqual([]);
  });
});

it("fails at once while the browser is offline, instead of loading until it is back", async () => {
  onlineManager.setOnline(false);
  outages = { "/settings": "network" };
  renderPage(<AppSettings />);
  await shown("Couldn’t load settings");
  await shown(OFFLINE_MESSAGE);
});
