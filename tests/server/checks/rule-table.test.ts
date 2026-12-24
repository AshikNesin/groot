import { describe, expect, it } from "vite-plus/test";
import { ruleTableProblems } from "../../../scripts/check-rule-table";

const ENFORCED = new Set(["R1", "R7"]);
const table = (...rows: string[]) =>
  ["# index", "## Rules and their enforcers", "", "| Rule | Enforcer |", "| --- | --- |", ...rows]
    .concat("", "## Testing", "R99 is not in the table.")
    .join("\n");
const R1_ROW = "| Packages never import from `apps/`. | R1 |";
const R7_ROW = "| No transactions in `packages/`. | R7 |";

describe("AGENTS.md rule table", () => {
  it("passes when it names exactly the enforced lint rule ids", () => {
    expect(ruleTableProblems(table(R1_ROW, R7_ROW), ENFORCED)).toEqual([]);
  });

  it("fails a row naming an id no lint rule has, naming the row", () => {
    expect(
      ruleTableProblems(table(R1_ROW, R7_ROW, "| Never ship on Fridays. | R99 |"), ENFORCED),
    ).toEqual([
      'AGENTS.md:8 row "Never ship on Fridays." names R99, which no enabled rule in scripts/lint/boundaries.ts has as its id. Fix the id, or add the rule there.',
    ]);
  });

  it("fails a lint rule that no row names", () => {
    expect(ruleTableProblems(table(R1_ROW), ENFORCED)).toEqual([
      "scripts/lint/boundaries.ts enforces R7, which no row of the AGENTS.md rule table names. Add R7 to the row of the rule it enforces, or delete the lint rule.",
    ]);
  });
});
