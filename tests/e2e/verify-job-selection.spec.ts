import { test, expect, type Page, type Locator } from "@playwright/test";
import { testUser } from "./test-user";

test.describe("Jobs page selection", () => {
  // null = job created but id not yet captured; undefined = nothing to clean.
  let createdJobId: string | null | undefined = undefined;

  /** The table shows `formatJobId(id)`: UUIDs truncated to their first 6 chars. */
  function displayJobId(id: string): string {
    return id.length > 8 ? id.substring(0, 6) : id;
  }

  /** The table row of a todo-summary job; rows are named "Job <name> (<short id>)". */
  function jobRowLocator(page: Page, rawJobId: string) {
    return page.getByRole("row", {
      name: `Job todo-summary (${displayJobId(rawJobId)})`,
      exact: true,
    });
  }

  /** Delete a job row via its row actions menu and the confirm dialog. */
  async function deleteJobRow(page: Page, jobRow: Locator) {
    await jobRow.hover();
    await jobRow.getByRole("button", { name: /^Actions for job/ }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(jobRow).not.toBeVisible();
  }

  /** Ids of the todo-summary jobs listed, read from each row's detail link (`/jobs/<id>`). */
  async function listedJobIds(page: Page): Promise<Set<string>> {
    const links = page.getByRole("link", { name: /^View details for job todo-summary / });
    const hrefs = await links.evaluateAll((els) =>
      els.map((el) => (el as HTMLAnchorElement).getAttribute("href") ?? ""),
    );
    return new Set(hrefs.map((h) => h.split("/").pop()!));
  }

  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel(/email/i).fill(testUser.email);
    await page.getByLabel(/password/i).fill(testUser.password);
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await page.waitForURL(/\/(todos|dashboard)/);
  });

  test.afterEach(async ({ page }) => {
    if (createdJobId === undefined) return; // no submit happened

    const idToDelete = createdJobId!;
    createdJobId = undefined;

    try {
      await page.goto("/jobs");
      await expect(page.getByRole("heading", { name: "Jobs", level: 1 })).toBeVisible();

      // Fail loudly if the created job can't be found — silent no-ops leave
      // orphans that accumulate across CI runs and make the suite flaky.
      const jobRow = jobRowLocator(page, idToDelete);
      await expect(jobRow).toBeVisible();
      await deleteJobRow(page, jobRow);
    } catch (error) {
      console.error(`Teardown cleanup failed for job ${idToDelete}:`, error);
    }
  });

  test("can select a job without navigating to job details page", async ({ page }) => {
    await page.goto("/jobs");
    await expect(page.getByRole("heading", { name: "Jobs", level: 1 })).toBeVisible();

    // Snapshot existing todo-summary job ids so we can identify the newly
    // created row by diffing — even if the success toast never appears or
    // vanishes before we can read it.
    const beforeIds = await listedJobIds(page);

    // Trigger a new job so we have at least one job in the table
    await page.getByRole("button", { name: /add job/i }).click();
    await page.locator("#job-name").click();
    await page.getByRole("menuitem", { name: "todo-summary" }).click();

    // Submit — the job is created server-side at this point.
    createdJobId = null;
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^add job$/i })
      .click();

    // Try to capture the id from the success toast first (fastest path).
    try {
      const viewJobLink = page.getByRole("link", { name: /view job/i });
      await expect(viewJobLink).toBeVisible({ timeout: 3000 });
      const href = await viewJobLink.getAttribute("href");
      if (href) {
        createdJobId = href.split("/").pop()!;
      }
    } catch {
      // Toast didn't appear or vanished — fall through to table diffing.
    }

    // If the toast didn't give us the id, diff the listed ids against the
    // pre-submit snapshot to find the new job deterministically.
    if (createdJobId === null) {
      await expect(async () => {
        const afterIds = await listedJobIds(page);
        const newIds = [...afterIds].filter((id) => !beforeIds.has(id));
        expect(newIds, "expected exactly one new todo-summary job").toHaveLength(1);
        createdJobId = newIds[0];
      }).toPass({ timeout: 10000 });
    }

    const jobRow = jobRowLocator(page, createdJobId!);
    await expect(jobRow).toBeVisible();

    const checkbox = jobRow.getByRole("checkbox", { name: /^Select job todo-summary/ });
    await checkbox.click();

    // Verify we are STILL on the /jobs page and haven't navigated
    await expect(page).toHaveURL(/\/jobs$/);

    // Verify that the checkbox is actually checked
    await expect(checkbox).toBeChecked();
  });
});
