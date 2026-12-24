import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vite-plus/test";
import { jobRunner } from "@groot/jobs/server";

/**
 * `registerJobs()` fails the boot for a definition the app loads but does not
 * list. It cannot know about one in a file the app never imports, so this test
 * loads every `.ts` file under `apps/web/src` and `packages/<name>/src` that
 * defines a job. The registration is the app's own, from
 * tests/server/setup.ts.
 */
it("the app registers every job that the source defines", async () => {
  const roots = ["apps/web/src", ...readdirSync("packages").map((name) => `packages/${name}/src`)];
  const files = roots
    .filter((root) => existsSync(root))
    .flatMap((root) =>
      readdirSync(root, { recursive: true, encoding: "utf8" }).map((file) =>
        path.resolve(root, file),
      ),
    )
    .filter((file) => file.endsWith(".ts") && /\bdefineJob\b/.test(readFileSync(file, "utf8")));

  for (const file of files) await import(file);
  expect(jobRunner.unregistered()).toEqual([]);
});
