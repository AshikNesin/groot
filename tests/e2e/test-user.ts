import { readFileSync } from "node:fs";
import path from "node:path";

export interface TestUser {
  email: string;
  password: string;
  name: string;
}

/** The account tests/e2e/global-setup.ts created for this run. */
export const testUser: TestUser = JSON.parse(
  readFileSync(path.resolve("tmp/e2e-user.json"), "utf8"),
) as TestUser;
