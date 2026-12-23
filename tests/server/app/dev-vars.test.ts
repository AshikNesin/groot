import { readFileSync } from "node:fs";
import { expect, it } from "vite-plus/test";
import { parseEnv } from "@groot/core/env";

// Project-local, because .dev.vars.example is: an app whose Worker entry fills
// these in itself ships no secrets in it.
it("boots in production with the keys .dev.vars.example ships for `wrangler dev`", () => {
  // wrangler.jsonc sets NODE_ENV=production, so the template must clear its checks.
  const vars = Object.fromEntries(
    readFileSync(".dev.vars.example", "utf8")
      .split("\n")
      .filter((line) => /^[A-Z_]+=/.test(line))
      .map((line) => {
        const at = line.indexOf("=");
        return [line.slice(0, at), line.slice(at + 1)];
      }),
  );
  expect(() => parseEnv({ NODE_ENV: "production", ...vars })).not.toThrow();
});
