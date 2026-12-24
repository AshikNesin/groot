import { describe, it, expect, beforeEach, afterEach } from "vite-plus/test";
import { rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { runSync } from "../../../.groot/lib/engine";
import { twoWayConflictMarkers } from "../../../.groot/lib/git";
import { openMergeBase, readManifest, type ConflictManifest } from "../../../.groot/lib/sync-state";
import { ensureMarkers } from "../../../.groot/resolve";
import {
  TIMEOUT,
  CORE_FILE,
  commitAll,
  coreContent,
  createFixture,
  editConfig,
  write,
  type Fixture,
} from "./fixture";

/**
 * groot:resolve rebuilds conflict markers when sync ran with
 * --skip-conflicts (CI), reading the merge base through the same lookup sync
 * uses.
 */
describe("groot resolve marker regeneration (integration)", () => {
  let fx: Fixture;

  beforeEach(async () => {
    fx = await createFixture();
    await write(fx.child, CORE_FILE, coreContent("7", "2"));
    await commitAll(fx.child, "local change");
    await write(fx.bp, CORE_FILE, coreContent("8", "2"));
    await commitAll(fx.bp, "upstream change");
    await runSync(fx.child, { mode: "apply", skipConflicts: true, force: false });
  });

  afterEach(async () => {
    await rm(fx.root, { recursive: true, force: true });
  });

  it(
    "writes diff3 markers with the last-sync base",
    async () => {
      const manifest = (await readManifest(fx.child))!;
      expect(manifest.conflicts.map((c) => c.file)).toEqual([CORE_FILE]);

      const state = await ensureMarkers(CORE_FILE, fx.child, manifest, {
        dir: async () => fx.bp,
        base: () => openMergeBase(fx.child, fx.bp, { commit: manifest.fromCommit }),
      });
      expect(state).toBe("ready");

      const content = await readFile(join(fx.child, CORE_FILE), "utf-8");
      expect(content).toMatch(/^<{7} .*\(current_repo\)\nexport const a = 7;$/m);
      expect(content).toMatch(/^\|{7} .*\(last_sync\)\nexport const a = 1;$/m);
      expect(content).toMatch(/^export const a = 8;\n>{7} .*\(groot_boilerplate\)$/m);
    },
    TIMEOUT,
  );

  it(
    "falls back to two-way markers when no base can be found",
    async () => {
      const manifest = (await readManifest(fx.child))!;
      await ensureMarkers(CORE_FILE, fx.child, manifest, {
        dir: async () => fx.bp,
        base: async () => null,
      });

      const content = await readFile(join(fx.child, CORE_FILE), "utf-8");
      expect(content).toContain("<<<<<<<");
      expect(content).not.toContain("|||||||");
    },
    TIMEOUT,
  );

  describe("a file that the last sync did not cover", () => {
    const SUITE = "tests/server/core/kv.test.ts";
    const sync = () => runSync(fx.child, { mode: "apply", skipConflicts: true, force: false });
    const groot = async (content: string) => {
      await write(fx.bp, SUITE, content);
      await commitAll(fx.bp, "change the kv suite");
    };
    /** A sync that ignores the suite, then `next`, then one that covers it. */
    async function coverSuite(ours: string, next: () => Promise<void>): Promise<ConflictManifest> {
      await write(fx.child, SUITE, ours);
      await editConfig(fx.child, (config) => (config.additional_exclusions = [SUITE]));
      await sync();
      await editConfig(fx.child, (config) => (config.additional_exclusions = []));
      await next();
      await sync();
      const manifest = (await readManifest(fx.child))!;
      expect(manifest.conflicts.map((c) => c.file)).toEqual([SUITE]);
      return manifest;
    }
    async function markersOf(manifest: ConflictManifest): Promise<string> {
      const state = await ensureMarkers(SUITE, fx.child, manifest, {
        dir: async () => fx.bp,
        base: () => openMergeBase(fx.child, fx.bp, { commit: manifest.fromCommit }),
      });
      expect(state).toBe("ready");
      return readFile(join(fx.child, SUITE), "utf-8");
    }

    it(
      "shows both sides when both syncs were at one groot commit",
      async () => {
        await groot("// groot's\n");
        const manifest = await coverSuite("// ours\n", async () => {});
        expect(manifest.fromCommit).toBe(manifest.toCommit);

        const markers = twoWayConflictMarkers(SUITE, "// ours\n", "// groot's\n");
        expect(await markersOf(manifest)).toBe(markers);

        // An older engine did not say that the file had no base.
        await write(fx.child, SUITE, "// ours\n");
        delete manifest.conflicts[0].hasBase;
        expect(await markersOf(manifest)).toBe(markers);
      },
      TIMEOUT,
    );

    it(
      "shows a groot change that the child's old copy never had",
      async () => {
        await groot(coreContent("1", "2"));
        await groot(coreContent("1", "3"));
        const manifest = await coverSuite(coreContent("5", "2"), () =>
          groot(coreContent("4", "3")),
        );

        // A merge with groot's copy at the last sync would keep `b = 2` without a word.
        expect(await markersOf(manifest)).toBe(
          twoWayConflictMarkers(SUITE, coreContent("5", "2"), coreContent("4", "3")),
        );
      },
      TIMEOUT,
    );
  });
});
