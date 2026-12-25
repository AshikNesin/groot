import React, { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { Link, RouterProvider, createBrowserRouter } from "react-router-dom";
import { GrootUIProvider } from "@groot/ui/provider";
import { Dialog, DialogContent, DialogTitle } from "@groot/ui/dialog";

function Home() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p>Home page</p>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Edit</DialogTitle>
          <Link to="/elsewhere" onClick={() => setOpen(false)}>
            Go elsewhere
          </Link>
        </DialogContent>
      </Dialog>
    </>
  );
}

function mount() {
  const router = createBrowserRouter([
    { path: "/before", element: <p>Before page</p> },
    { path: "/home", element: <Home /> },
    { path: "/elsewhere", element: <p>Elsewhere page</p> },
  ]);
  render(
    <GrootUIProvider>
      <RouterProvider router={router} />
    </GrootUIProvider>,
  );
  return router;
}

const back = () => window.history.back();

describe("browser Back with a dialog open", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/before");
    window.history.pushState(null, "", "/home");
  });

  it("closes the dialog and stays on the page", async () => {
    const user = userEvent.setup();
    const router = mount();
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Edit" })).toBeTruthy());

    back();

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(router.state.location.pathname).toBe("/home");
    expect(screen.getByText("Home page")).toBeTruthy();
  });

  it("leaves no extra history entry when the dialog is closed with Escape", async () => {
    const user = userEvent.setup();
    const router = mount();
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Edit" })).toBeTruthy());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(window.history.state?.__overlay).toBeUndefined());

    back();

    await waitFor(() => expect(router.state.location.pathname).toBe("/before"));
  });

  it("goes back to the page the dialog was opened on after leaving from it", async () => {
    const user = userEvent.setup();
    const router = mount();
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.click(await screen.findByRole("link", { name: "Go elsewhere" }));
    expect(await screen.findByText("Elsewhere page")).toBeTruthy();

    back();
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
    back();
    await waitFor(() => expect(router.state.location.pathname).toBe("/before"));
  });

  it("lands on the page the app navigates to while the dialog's entry is being removed", async () => {
    const user = userEvent.setup();
    const router = mount();
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(window.history.state?.__overlay).toBeDefined());
    const realBack = window.history.back.bind(window.history);
    window.history.back = () => {
      window.history.back = realBack;
      realBack();
      void router.navigate("/elsewhere");
    };
    try {
      await user.keyboard("{Escape}");
      expect(await screen.findByText("Elsewhere page")).toBeTruthy();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(router.state.location.pathname).toBe("/elsewhere");
      expect(window.location.pathname).toBe("/elsewhere");
    } finally {
      window.history.back = realBack;
    }
  });
});
