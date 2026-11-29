import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { createShellQueryClient, ShellQueryProvider } from "@groot/shell/lib/query-client";
import { GrootUIProvider } from "@groot/ui/provider";
import { Consent, navigation } from "@groot/shell/pages/oauth/Consent";
import type { AuthorizationRequestView } from "@groot/shell/services/mcp";

const REQUEST: AuthorizationRequestView = {
  id: "req-1",
  client: {
    id: "https://client.example.com/oauth/client.json",
    name: "Example Desktop",
    uri: null,
    logoUri: null,
    kind: "metadata-document",
    host: "client.example.com",
  },
  redirectUri: "http://127.0.0.1:33418/callback",
  redirectHost: "127.0.0.1:33418",
  redirectIsLoopback: true,
  scopes: [{ name: "mcp", description: "Use this app's MCP tools, resources and prompts as you" }],
};

const REDIRECT =
  "http://127.0.0.1:33418/callback?code=groot_ac_x&state=s&iss=http%3A%2F%2Flocalhost";

type Call = { method: string; url: string; body?: unknown };

function stubFetch(authorization: Response | (() => Response)) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
    calls.push({ method, url, body });
    if (url === "/api/v1/mcp/authorizations/req-1" && method === "GET") {
      return typeof authorization === "function" ? authorization() : authorization;
    }
    if (url === "/api/v1/mcp/authorizations/req-1" && method === "POST") {
      return Response.json({ success: true, data: { redirectTo: REDIRECT } });
    }
    return Response.json(
      { success: false, error: { code: "NOT_FOUND", message: url } },
      { status: 404 },
    );
  });
  return calls;
}

function renderAt(path: string) {
  return render(
    <ShellQueryProvider client={createShellQueryClient({ queries: { retry: false } })}>
      <GrootUIProvider>
        <MemoryRouter initialEntries={[path]}>
          <Consent />
        </MemoryRouter>
      </GrootUIProvider>
    </ShellQueryProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Consent", () => {
  it("shows the client, and on Allow sends the approval and follows the client redirect", async () => {
    const calls = stubFetch(() => Response.json({ success: true, data: REQUEST }));
    const assign = vi.spyOn(navigation, "assign").mockImplementation(() => {});
    renderAt("/connect?request=req-1");

    expect(await screen.findByRole("heading", { name: "Connect Example Desktop?" })).toBeTruthy();
    expect(screen.getByText("client.example.com")).toBeTruthy();
    expect(screen.getByText("A program on this computer is asking")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Allow" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith(REDIRECT));
    expect(calls).toContainEqual({
      method: "POST",
      url: "/api/v1/mcp/authorizations/req-1",
      body: { approve: true },
    });
  });

  it("sends a refusal on Decline", async () => {
    const calls = stubFetch(() => Response.json({ success: true, data: REQUEST }));
    vi.spyOn(navigation, "assign").mockImplementation(() => {});
    renderAt("/connect?request=req-1");

    await userEvent.click(await screen.findByRole("button", { name: "Decline" }));
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: "POST",
        url: "/api/v1/mcp/authorizations/req-1",
        body: { approve: false },
      }),
    );
  });

  it("shows the server's reason when the request has expired", async () => {
    stubFetch(() =>
      Response.json(
        {
          success: false,
          error: {
            code: "AUTHORIZATION_REQUEST_NOT_FOUND",
            message: "This authorization request has expired or was already answered.",
          },
        },
        { status: 404 },
      ),
    );
    renderAt("/connect?request=req-1");
    expect(
      await screen.findByText("This authorization request has expired or was already answered."),
    ).toBeTruthy();
  });

  it("shows an error the authorization endpoint could not send to the client", async () => {
    stubFetch(() => Response.json({ success: true, data: REQUEST }));
    renderAt(
      "/connect?error=invalid_request&error_description=redirect_uri%20is%20not%20registered",
    );
    expect(await screen.findByText("redirect_uri is not registered")).toBeTruthy();
  });

  it("offers no Allow button inside a frame", async () => {
    stubFetch(() => Response.json({ success: true, data: REQUEST }));
    vi.spyOn(window, "top", "get").mockReturnValue({} as Window);
    renderAt("/connect?request=req-1");
    expect(await screen.findByText("Open this page in its own window")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Allow" })).toBeNull();
  });
});
