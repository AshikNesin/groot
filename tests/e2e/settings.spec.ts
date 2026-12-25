import { test, expect } from "@playwright/test";
import { testUser } from "./test-user";

test.describe("App settings (authenticated)", () => {
  test.beforeEach(async ({ page }) => {
    // Login before each test
    await page.goto("/login");
    await page.getByLabel(/email/i).fill(testUser.email);
    await page.getByLabel(/password/i).fill(testUser.password);
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await page.waitForURL(/\/(todos|dashboard)/);
  });

  test("search opens a section, and the sidebar switches sections", async ({ page }) => {
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings\/account$/);
    await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();

    await page.keyboard.press("/");
    await page.keyboard.type("dark");
    await expect(page.getByRole("option").first()).toContainText("Appearance");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/settings\/appearance$/);
    await expect(page.getByRole("heading", { level: 1, name: "Appearance" })).toBeVisible();

    await page
      .getByRole("navigation", { name: "Settings sections" })
      .getByRole("link", { name: "Security" })
      .click();
    await expect(page).toHaveURL(/\/settings\/security$/);
    await expect(page.getByRole("heading", { level: 1, name: "Security" })).toBeVisible();
    await expect(page.getByRole("button", { name: /add passkey/i })).toBeVisible();
  });

  test("create, edit, and persist a setting through the full round trip", async ({ page }) => {
    await page.goto("/settings/configuration");
    const key = `e2e.setting.${Date.now()}`;

    // Create — the editor should open with the new setting auto-selected
    await page.getByRole("button", { name: /add setting/i }).click();
    await page.getByPlaceholder(/featureflags/i).fill(key);
    await page.getByRole("button", { name: /^create$/i }).click();
    await expect(page.getByRole("heading", { name: key })).toBeVisible();

    // Edit the description and the JSON value, then save
    await page.getByLabel("Description").fill("created by e2e test");
    const editor = page.locator(".cm-content");
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type('{"enabled": true}');
    await page.getByRole("button", { name: /save changes/i }).click();
    await expect(page.getByText(/updated successfully/i)).toBeVisible();

    // Persistence: a full reload forces a fresh fetch from the server
    await page.reload();
    await page.getByRole("button", { name: key }).click();
    await expect(page.getByLabel("Description")).toHaveValue("created by e2e test");
    await expect(page.locator(".cm-content")).toContainText('"enabled": true');

    // Delete via the confirm dialog — the list should drop the entry
    await page.getByRole("button", { name: /^delete$/i }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText(/no setting selected/i)).toBeVisible();
    await expect(page.getByRole("button", { name: key })).not.toBeVisible();
  });
});
