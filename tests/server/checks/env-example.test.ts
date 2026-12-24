import { describe, expect, it } from "vite-plus/test";
import { undocumentedEnvKeys } from "../../../scripts/check-env-example";

describe("env example guard", () => {
  const example = "# Prose that names NEW_KEY= is no entry.\nPORT=3000\n# SENTRY_DSN=\nEXTRA=\n";

  it("passes when every schema key has a line, set or commented", () => {
    expect(undocumentedEnvKeys(["PORT", "SENTRY_DSN"], example)).toEqual([]);
  });

  it("fails a schema key the template lacks", () => {
    expect(undocumentedEnvKeys(["PORT", "NEW_KEY"], example)).toEqual(["NEW_KEY"]);
  });

  it("does not take a longer key for the one it contains", () => {
    expect(undocumentedEnvKeys(["RP_ID"], "RP_ID_HINT=\nOLD_RP_ID=\n")).toEqual(["RP_ID"]);
  });
});
