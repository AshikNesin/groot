import { describe, expect, it } from "vite-plus/test";
import { errorMessage } from "@groot/core/errors";
import { sha256 } from "@groot/core/utils/encoding.utils";

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

describe("sha256", () => {
  it("hashes a string's UTF-8 bytes", async () => {
    expect(hex(await sha256("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(hex(await sha256("é"))).toBe(
      "4a99557e4033c3539de2eb65472017cad5f9557f7a0625a09f1c3f6e2ba69c4c",
    );
  });
});

describe("errorMessage", () => {
  it("reads an Error's message, and any other thrown value as text", () => {
    expect(errorMessage(new TypeError("bad input"))).toBe("bad input");
    expect(errorMessage("plain")).toBe("plain");
    expect(errorMessage(404)).toBe("404");
    expect(errorMessage(undefined)).toBe("undefined");
  });
});
