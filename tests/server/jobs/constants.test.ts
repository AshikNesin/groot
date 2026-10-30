import { describe, expect, it } from "vite-plus/test";
import { JOB_STATES, VALID_JOB_STATES, isValidJobState } from "@groot/jobs/server";

describe("job constants", () => {
  it("exposes the five states", () => {
    expect(VALID_JOB_STATES).toEqual(["created", "active", "completed", "failed", "cancelled"]);
    expect(isValidJobState(JOB_STATES.ACTIVE)).toBe(true);
    expect(isValidJobState("retry")).toBe(false);
  });
});
