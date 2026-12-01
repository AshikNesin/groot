import { describe, expect, it } from "vite-plus/test";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@groot/ui/dialog";
import { Button } from "@groot/ui/button";

function Example({ dismissOnOutsideClick }: { dismissOnOutsideClick?: boolean }) {
  return (
    <Dialog>
      <DialogTrigger render={<Button />}>Open</DialogTrigger>
      <DialogContent dismissOnOutsideClick={dismissOnOutsideClick}>
        <DialogTitle>Dialog body</DialogTitle>
      </DialogContent>
    </Dialog>
  );
}

/** The overlay is what a user actually clicks "outside" on; body is pointer-events:none while open. */
async function clickOutside(user: ReturnType<typeof userEvent.setup>) {
  const overlay = document.querySelector<HTMLElement>('[data-slot="dialog-overlay"]');
  expect(overlay).not.toBeNull();
  await user.click(overlay!);
}

describe("DialogContent", () => {
  it("dismisses on a click outside by default", async () => {
    const user = userEvent.setup();
    render(<Example />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(screen.getByText("Dialog body")).toBeVisible());

    await clickOutside(user);

    await waitFor(() => expect(screen.queryByText("Dialog body")).not.toBeInTheDocument());
  });

  it("stays open on a click outside when opted out", async () => {
    const user = userEvent.setup();
    render(<Example dismissOnOutsideClick={false} />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    // Fully open (its entrance applied) before the stray click.
    await waitFor(() => expect(screen.getByText("Dialog body")).toBeVisible());

    await clickOutside(user);

    expect(screen.getByText("Dialog body")).toBeVisible();
  });
});
