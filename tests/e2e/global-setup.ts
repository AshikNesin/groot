import { seed } from "../../scripts/seed";

/**
 * Make sure the e2e login user exists. The dev server started by Playwright's
 * webServer uses the same DATABASE_URL, so the user is visible to it.
 */
async function globalSetup() {
  await seed();
  console.log("E2E seed: test user ready");
}

export default globalSetup;
