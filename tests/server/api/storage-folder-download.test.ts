import { crc32 as zlibCrc32 } from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import { storage } from "@groot/core/storage";
import { zipSize, zipStream } from "@groot/core/storage/zip";
import { signIn } from "./client";
import { createTestApp } from "./kit-app";

const app = createTestApp();

interface ZipMember {
  name: string;
  crc: number;
  size: number;
  bytes: Uint8Array;
}

/**
 * Read a ZIP the way unzip tools do: from the end-of-central-directory record,
 * through each central header to its local header and stored bytes.
 */
function readZip(archive: Uint8Array): ZipMember[] {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const end = archive.byteLength - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const members: ZipMember[] = [];
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    expect(view.getUint16(at + 10, true)).toBe(0); // stored
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const offset = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(archive.subarray(at + 46, at + 46 + nameLength));
    expect(view.getUint32(offset, true)).toBe(0x04034b50);
    const start =
      offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
    members.push({ name, crc, size, bytes: archive.subarray(start, start + size) });
    at += 46 + nameLength;
  }
  return members;
}

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe("GET /storage/folders/download", () => {
  it("streams the folder as a ZIP with its sub-folders, empty folders and exact length", async () => {
    const { token } = await signIn(app);
    await storage.put("work/docs/a.txt", "alpha");
    await storage.put("work/docs/sub/b.txt", "beta ✓");
    await storage.put("work/docs/empty/.keep", "");
    await storage.put("work/other.txt", "not in the folder");

    const response = await app.request("/api/v1/storage/folders/download?folderPath=work/docs", {
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="docs.zip"');
    const archive = new Uint8Array(await response.arrayBuffer());
    expect(Number(response.headers.get("content-length"))).toBe(archive.byteLength);

    const members = readZip(archive);
    expect(members.map((member) => member.name)).toEqual([
      "docs/a.txt",
      "docs/empty/",
      "docs/sub/b.txt",
    ]);
    for (const member of members) expect(member.crc).toBe(zlibCrc32(member.bytes));
    expect(text(members[0]!.bytes)).toBe("alpha");
    expect(text(members[2]!.bytes)).toBe("beta ✓");
    expect(members[1]!.size).toBe(0);
  });

  it("downloads the whole bucket when no folder is given", async () => {
    const { token } = await signIn(app);
    await storage.put("top.txt", "t");
    await storage.put("dir/inner.txt", "i");

    const response = await app.request("/api/v1/storage/folders/download", {
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="storage.zip"');
    const names = readZip(new Uint8Array(await response.arrayBuffer())).map((m) => m.name);
    expect(names).toEqual(expect.arrayContaining(["top.txt", "dir/inner.txt"]));
  });

  it("answers 404 for a folder with nothing in it and 400 for a bad path", async () => {
    const { token } = await signIn(app);
    const headers = { authorization: `Bearer ${token}` };
    expect(
      (await app.request("/api/v1/storage/folders/download?folderPath=nope", { headers })).status,
    ).toBe(404);
    expect(
      (await app.request("/api/v1/storage/folders/download?folderPath=a/../b", { headers })).status,
    ).toBe(400);
  });
});

describe("zipStream", () => {
  it("errors instead of sending a corrupt archive when a file's size changed", async () => {
    const entries = [{ name: "a.txt", size: 3, lastModified: null }];
    const stream = zipStream(entries, async () => new Blob(["longer than three"]).stream());
    await expect(new Response(stream).arrayBuffer()).rejects.toThrow(/a\.txt grew/);
  });

  it("refuses more entries than the classic format holds", () => {
    const entries = Array.from({ length: 0x10000 }, (_, i) => ({
      name: `${i}`,
      size: 0,
      lastModified: null,
    }));
    expect(() => zipSize(entries)).toThrow(/at most 65535/);
  });
});
