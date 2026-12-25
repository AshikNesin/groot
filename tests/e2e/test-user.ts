import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

export interface TestUser {
  email: string;
  password: string;
  name: string;
}

/** The account tests/e2e/global-setup.ts created for this run. */
export function testUser(): TestUser {
  return JSON.parse(readFileSync(path.resolve("tmp/e2e-user.json"), "utf8")) as TestUser;
}

/** Sign in through the real /login form with this run's generated account. */
export async function signInWithTestUser(page: Page): Promise<void> {
  const user = testUser();
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(user.email);
  await page.getByLabel(/password/i).fill(user.password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await page.waitForURL(/\/(todos|dashboard)/);
}
