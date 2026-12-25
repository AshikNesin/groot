import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const userFile = path.resolve("tmp/e2e-user.json");

/**
 * Playwright's webServer starts a fresh `data/e2e.db` and seeds its todos, but
 * scripts/seed.ts creates no account. Create the suite's own admin through the
 * first-run setup route with a random password generated for this run, and
 * write it to a git-ignored file the specs read. No credential is committed.
 */
async function globalSetup() {
  const deadline = Date.now() + 120_000;
  let ready = false;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseURL}/ready`);
      if (res.ok) {
        ready = true;
        break;
      }
    } catch {
      // server still starting
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error(`E2E server at ${baseURL} did not become ready`);

  const status = (await (await fetch(`${baseURL}/api/v1/auth/setup`)).json()) as {
    data?: { needsSetup?: boolean };
  };
  if (!status.data?.needsSetup) {
    throw new Error(
      `An account already exists at ${baseURL}. Playwright needs a fresh database: stop any server on that port.`,
    );
  }

  const user = {
    email: `e2e-${randomBytes(4).toString("hex")}@example.com`,
    password: randomBytes(24).toString("base64url"),
    name: "E2E User",
  };
  const res = await fetch(`${baseURL}/api/v1/auth/setup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(user),
  });
  if (res.status !== 201) {
    throw new Error(`E2E setup failed with ${res.status}: ${await res.text()}`);
  }
  mkdirSync(path.dirname(userFile), { recursive: true });
  writeFileSync(userFile, `${JSON.stringify(user, null, 2)}\n`);
  console.log("E2E setup: generated test user ready");
}

export default globalSetup;
