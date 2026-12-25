import { test, expect } from "@playwright/test";
import { testUser } from "./test-user";

test.describe("Todos page (authenticated)", () => {
  test.beforeEach(async ({ page }) => {
    // Login before each test
    await page.goto("/login");
    await page.getByLabel(/email/i).fill(testUser.email);
    await page.getByLabel(/password/i).fill(testUser.password);
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    // Wait for redirect to a specific page after login
    await page.waitForURL(/\/(todos|dashboard)/);
  });

  test("can view todos page", async ({ page }) => {
    await page.goto("/todos");
    // Match only the page <h1>, not todo card titles (<h3>) that may contain "todo"
    await expect(page.getByRole("heading", { name: "Todos", level: 1 })).toBeVisible();
  });

  test("can create a new todo", async ({ page }) => {
    await page.goto("/todos");

    // Open the create dialog
    await page.getByRole("button", { name: /create todo/i }).click();

    const uniqueTodo = `Test Todo ${Date.now()}`;
    await page.getByLabel("Title").fill(uniqueTodo);
    await page.getByRole("button", { name: /^create$/i }).click();
    await expect(page.getByText(uniqueTodo)).toBeVisible();
  });
});
