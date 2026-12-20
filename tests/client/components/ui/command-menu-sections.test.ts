import { describe, expect, it } from "vite-plus/test";
import { sectionRows, type CommandMenuItemData } from "@groot/ui/command-menu";

const items: CommandMenuItemData[] = [
  { value: "settings", label: "Settings", group: "Pages" },
  { value: "storage", label: "Storage", group: "Pages" },
  { value: "new-job", label: "New job", group: "Actions" },
  { value: "job-settings", label: "Job settings", group: "Actions" },
];

const headings = (query: string, visible = items) =>
  sectionRows(visible, undefined, "Suggestions", query).map((section) => [
    section.heading,
    section.items.map((item) => item.value),
  ]);

describe("command menu sections", () => {
  it("leads with the rows whose label starts with the query, under Best matches", () => {
    const matching = items.filter((item) => /set/i.test(item.label));
    expect(headings("set", matching)).toEqual([
      ["Best matches", ["settings"]],
      ["Actions", ["job-settings"]],
    ]);
  });

  it("keeps the groups when every row, or none, starts with the query", () => {
    expect(
      headings(
        "s",
        items.filter((item) => item.label.startsWith("S")),
      ),
    ).toEqual([["Pages", ["settings", "storage"]]]);
    expect(
      headings(
        "job",
        items.filter((item) => item.value === "job-settings"),
      ),
    ).toEqual([["Actions", ["job-settings"]]]);
    expect(headings("")).toEqual([
      ["Pages", ["settings", "storage"]],
      ["Actions", ["new-job", "job-settings"]],
    ]);
  });
});
