import { readFileSync } from "node:fs";
import { expect, it } from "vite-plus/test";
import { parseEnv } from "@groot/core/env";

// Project-local, because .dev.vars.example is: an app whose Worker entry fills
// these in itself ships no secrets in it.
function templateVars(): Record<string, string> {
  return Object.fromEntries(
    readFileSync(".dev.vars.example", "utf8")
      .split("\n")
      .filter((line) => /^[A-Z_]+=/.test(line))
      .map((line) => {
        const at = line.indexOf("=");
        return [line.slice(0, at), line.slice(at + 1)];
      }),
  );
}

it("ships no secret values in the wrangler dev template", () => {
  const vars = templateVars();
  expect(vars.JWT_SECRET_KEY).toBe("");
  expect(vars.ADMIN_AUTH_KEY).toBe("");
  expect(() => parseEnv({ NODE_ENV: "production", ...vars })).toThrow(
    /JWT_SECRET_KEY, ADMIN_AUTH_KEY/,
  );
});

it("boots in production once the template's secrets are filled in", () => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const generated = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const vars = { ...templateVars(), JWT_SECRET_KEY: generated, ADMIN_AUTH_KEY: generated };
  expect(() => parseEnv({ NODE_ENV: "production", ...vars })).not.toThrow();
});
