import { describe, expect, it } from "vite-plus/test";
import { config, setConfig } from "@groot/core/config";
import { dummyHash } from "@groot/core/auth/auth.service";
import { hashPassword, needsRehash, verifyPassword } from "@groot/core/utils/password.utils";

// The setup booted the project's app, which may set its own iteration count.
setConfig();

describe("password hashing", () => {
  it("round-trips and rejects wrong passwords", async () => {
    const hash = await hashPassword("s3cret!");
    expect(hash.startsWith(`pbkdf2-sha256$${config.auth.passwordIterations}$`)).toBe(true);
    expect(await verifyPassword("s3cret!", hash)).toBe(true);
    expect(await verifyPassword("S3cret!", hash)).toBe(false);
  });

  it("hashes with the iteration count the app configures", async () => {
    // The count is a tunable: Workers caps PBKDF2 at 100,000, Node does not,
    // so a Node deployment raises it.
    const before = await hashPassword("x");
    setConfig({ auth: { passwordIterations: 1_000 } });
    try {
      const lowered = await hashPassword("x");
      expect(lowered.startsWith("pbkdf2-sha256$1000$")).toBe(true);
      expect(needsRehash(lowered)).toBe(false);
      // A hash from the other count still verifies, and is flagged for an
      // upgrade on the next login.
      expect(await verifyPassword("x", before)).toBe(true);
      expect(needsRehash(before)).toBe(true);
    } finally {
      setConfig();
    }
    expect(needsRehash(before)).toBe(false);
    expect(needsRehash(await hashPassword("x"))).toBe(false);
  });

  it("checks an unknown email against a dummy hash at the configured count", () => {
    // Login verifies an unknown email against a dummy hash, so that it takes
    // as long as a known one. The dummy must be made with the configured
    // iteration count: if it kept an old count while accounts hash at a new
    // one, an unknown email would answer at a different speed, and the
    // difference would say which emails have accounts.
    try {
      for (const passwordIterations of [10_000, 100_000, 600_000]) {
        setConfig({ auth: { passwordIterations } });
        const [, iterations] = dummyHash().split("$");
        expect(Number(iterations)).toBe(passwordIterations);
        // So a hash made now and the dummy are of a kind.
        expect(needsRehash(dummyHash())).toBe(false);
      }
    } finally {
      setConfig();
    }
  });

  it("uses a fresh salt per hash", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });

  it("rejects malformed stored hashes instead of throwing", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "$2a$10$notbcryptanymore")).toBe(false);
    expect(await verifyPassword("x", "pbkdf2-sha256$100000$abc")).toBe(false);
    // pass the shape check but fail to decode or derive
    expect(await verifyPassword("x", "pbkdf2-sha256$0$c2FsdA$aGFzaA")).toBe(false);
    expect(await verifyPassword("x", "pbkdf2-sha256$NaN$c2FsdA$aGFzaA")).toBe(false);
    expect(await verifyPassword("x", "pbkdf2-sha256$100000$%%%$***")).toBe(false);
  });

  it("flags hashes with a different iteration count", async () => {
    expect(needsRehash(await hashPassword("x"))).toBe(false);
    expect(needsRehash("pbkdf2-sha256$1000$AAAA$BBBB")).toBe(true);
  });
});
