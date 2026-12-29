import { test, expect } from "@playwright/test";
import { signInWithTestUser } from "./test-user";

test.describe("Login page", () => {
  test("login page loads", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible();
  });

  test("can login with test user", async ({ page }) => {
    await signInWithTestUser(page);

    // Should redirect after successful login
    await expect(page).not.toHaveURL(/.*login.*/);
  });

  test("shows error with invalid credentials", async ({ page }) => {
    await page.goto("/login");

    await page.getByLabel(/email/i).fill("wrong@example.com");
    await page.getByLabel(/password/i).fill("wrongpassword");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();

    // Should stay on login page
    await expect(page).toHaveURL(/.*login.*/);
  });
});
