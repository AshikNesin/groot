/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vite-plus/test";
import { z } from "zod";
import { Form } from "@groot/ui/form";
import { GrootUIProvider } from "@groot/ui/provider";

it("tells the person when a submit fails and the caller did not handle it", async () => {
  render(
    <GrootUIProvider>
      <Form
        schema={z.object({})}
        defaultValues={{}}
        onSubmit={() => Promise.reject(new Error("offline"))}
      >
        <button type="submit">Save</button>
      </Form>
    </GrootUIProvider>,
  );

  await userEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
});
