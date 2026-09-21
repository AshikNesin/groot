import { afterAll, describe, expect, it } from "vite-plus/test";
import { files } from "@groot/core/storage";
import { copyFile } from "@groot/core/storage/storage.service";

/**
 * copyFile — duplicates a stored object (workflow templates, derived files).
 * 404s when the source is missing; the copy is byte-identical and independent.
 */
const SRC = "test-copyfile-src.txt";
const DST = "test-copyfile-dst.txt";

afterAll(async () => {
  await files.delete([SRC, DST]).catch(() => {});
});

describe("copyFile", () => {
  it("duplicates an existing object and reports the new path", async () => {
    await files.upload(SRC, "hello copy");
    const result = await copyFile({ oldPath: SRC, newPath: DST });
    expect(result).toEqual({ newPath: DST });
    const stored = await files.download(DST);
    expect(await stored.text()).toBe("hello copy");
  });

  it("throws 404 when the source path does not exist", async () => {
    await expect(copyFile({ oldPath: "missing-src.txt", newPath: "whatever.txt" })).rejects.toThrow(
      /Source file not found/,
    );
  });

  it("the copy is independent of the source (later edits do not propagate)", async () => {
    await files.upload(SRC, "v2");
    const stored = await files.download(DST);
    expect(await stored.text()).toBe("hello copy");
  });
});
