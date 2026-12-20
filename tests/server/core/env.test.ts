import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { DEV_DEFAULTS, defaultDatabaseUrl, parseEnv } from "@groot/core/env";

describe("env", () => {
  it("boots with development defaults when nothing is set", () => {
    const env = parseEnv({});
    expect(env.NODE_ENV).toBe("development");
    expect(env.DATABASE_URL).toBe("file:./data/dev.db");
    expect(env.PORT).toBe(3000);
    expect(env.JWT_SECRET_KEY).toBe(DEV_DEFAULTS.JWT_SECRET_KEY);
    expect(env.ADMIN_AUTH_KEY).toBe(DEV_DEFAULTS.ADMIN_AUTH_KEY);
  });

  it("treats empty strings as unset", () => {
    const env = parseEnv({ PORT: "", LOG_LEVEL: "", JWT_SECRET_KEY: "" });
    expect(env.PORT).toBe(3000);
    expect(env.LOG_LEVEL).toBeUndefined();
    expect(env.JWT_SECRET_KEY).toBe(DEV_DEFAULTS.JWT_SECRET_KEY);
  });

  it("coerces and validates values", () => {
    expect(parseEnv({ PORT: "8080" }).PORT).toBe(8080);
    expect(() => parseEnv({ PORT: "nope" })).toThrow(/PORT/);
    expect(() => parseEnv({ NODE_ENV: "staging" })).toThrow(/NODE_ENV/);
    expect(() => parseEnv({ JWT_SECRET_KEY: "short" })).toThrow(/32 characters/);
  });

  it("refuses development fallbacks in production", () => {
    expect(() => parseEnv({ NODE_ENV: "production" })).toThrow(
      /JWT_SECRET_KEY, ADMIN_AUTH_KEY, ORIGIN$/m,
    );
    const env = parseEnv({
      NODE_ENV: "production",
      JWT_SECRET_KEY: "x".repeat(40),
      ADMIN_AUTH_KEY: "a-strong-admin-key-with-enough-entropy",
      ORIGIN: "https://app.example.com",
    });
    expect(env.ORIGIN).toBe("https://app.example.com");
    expect(env.RP_ID).toBe("app.example.com");
    expect(env.DATABASE_URL).toBe("file:/data/prod.db");
  });

  it("takes RP_ID from ORIGIN's hostname, unless it is set", () => {
    expect(parseEnv({}).RP_ID).toBe("localhost");
    expect(parseEnv({ ORIGIN: "https://app.example.com:8443" }).RP_ID).toBe("app.example.com");
    expect(parseEnv({ ORIGIN: "https://app.example.com", RP_ID: "example.com" }).RP_ID).toBe(
      "example.com",
    );
  });

  it("refuses a short ADMIN_AUTH_KEY in production, as it does a short JWT_SECRET_KEY", () => {
    // The key is the only guard on user management and can be guessed online.
    for (const ADMIN_AUTH_KEY of ["a", "admin", "x".repeat(31)]) {
      expect(() =>
        parseEnv({
          NODE_ENV: "production",
          JWT_SECRET_KEY: "x".repeat(40),
          ADMIN_AUTH_KEY,
          ORIGIN: "https://app.example.com",
          RP_ID: "app.example.com",
        }),
      ).toThrow(/ADMIN_AUTH_KEY/);
    }
  });

  it("boots in production with the keys the repository ships for it", () => {
    // Two shipped files carry secrets for a production-mode boot: the CI step
    // that starts the built bundle, and the template for `wrangler dev`
    // (wrangler.jsonc sets NODE_ENV=production). Each is read from the file
    // itself, so a key that stops clearing the minimum fails here by name.
    const dotenv = (path: string) =>
      Object.fromEntries(
        readFileSync(path, "utf8")
          .split("\n")
          .filter((line) => /^[A-Z_]+=/.test(line))
          .map((line) => {
            const at = line.indexOf("=");
            return [line.slice(0, at), line.slice(at + 1)];
          }),
      );
    const workflow = readFileSync(".github/workflows/test.yml", "utf8");
    const step = workflow.slice(workflow.indexOf("name: Pruned production boot"));
    const ci = Object.fromEntries(
      [
        ...step
          .slice(step.indexOf("env:"), step.indexOf("run:"))
          .matchAll(/^\s+([A-Z_]+): (.+)$/gm),
      ].map(([, key, value]) => [key!, value!]),
    );
    expect(Object.keys(ci)).toEqual(
      expect.arrayContaining(["NODE_ENV", "JWT_SECRET_KEY", "ADMIN_AUTH_KEY", "ORIGIN"]),
    );

    const shipped: Array<[string, Record<string, string>]> = [
      [".github/workflows/test.yml (Pruned production boot)", ci],
      [".dev.vars.example", { NODE_ENV: "production", ...dotenv(".dev.vars.example") }],
    ];
    for (const [file, vars] of shipped) expect(() => parseEnv(vars), file).not.toThrow();
  });

  it("keeps an explicit DATABASE_URL in every environment", () => {
    expect(parseEnv({ DATABASE_URL: ":memory:" }).DATABASE_URL).toBe(":memory:");
    expect(defaultDatabaseUrl("test")).toBe("file:./data/dev.db");
    expect(defaultDatabaseUrl("production")).toBe("file:/data/prod.db");
  });

  it("trusts loopback and private networks unless TRUSTED_PROXIES replaces them", () => {
    expect(parseEnv({}).TRUSTED_PROXIES).toEqual([
      "127.0.0.0/8",
      "10.0.0.0/8",
      "172.16.0.0/12",
      "192.168.0.0/16",
      "::1",
      "fc00::/7",
    ]);
    expect(parseEnv({ TRUSTED_PROXIES: " 10.0.0.0/8, 127.0.0.1,::1 " }).TRUSTED_PROXIES).toEqual([
      "10.0.0.0/8",
      "127.0.0.1",
      "::1",
    ]);
    expect(parseEnv({ TRUSTED_PROXIES: "none" }).TRUSTED_PROXIES).toEqual([]);
    expect(parseEnv({ TRUSTED_PROXIES: " NONE " }).TRUSTED_PROXIES).toEqual([]);
    expect(parseEnv({ TRUSTED_PROXIES: "2001:db8::/32,fd00::1/128,::/0" }).TRUSTED_PROXIES).toEqual(
      ["2001:db8::/32", "fd00::1/128", "::/0"],
    );
    for (const bad of [
      "proxy.internal",
      "10.0.0.0/33",
      "10.0.0.0/08",
      "10.0.0.256",
      "::1/129",
      "::1/064",
      "fe80::1%eth0",
      "[::1]",
      "*",
      "none,::1",
    ]) {
      expect(() => parseEnv({ TRUSTED_PROXIES: bad })).toThrow(/TRUSTED_PROXIES/);
    }
  });

  it("rejects a TRUSTED_PROXIES range with bits set past its prefix, naming the entry and the fix", () => {
    for (const bad of ["::ffff:10.0.0.0/8", "::ffff:192.168.0.0/16", "fd00::1/0", "10.0.0.1/0"]) {
      expect(() => parseEnv({ TRUSTED_PROXIES: `127.0.0.1,${bad}` })).toThrow(
        `TRUSTED_PROXIES: "${bad}" has bits set past its /${bad.split("/")[1]} prefix`,
      );
    }
    expect(() => parseEnv({ TRUSTED_PROXIES: "::ffff:10.0.0.0/8" })).toThrow(
      /write the range's first address, and IPv4 ranges in IPv4 form/,
    );
    expect(parseEnv({ TRUSTED_PROXIES: "::ffff:10.0.0.0/104" }).TRUSTED_PROXIES).toEqual([
      "::ffff:10.0.0.0/104",
    ]);
  });

  it("drops variables outside the schema", () => {
    const env = parseEnv({ SOURCE_COMMIT: "abc", OPENAI_API_KEY: "sk-test" });
    expect(env).not.toHaveProperty("SOURCE_COMMIT");
    expect(env).not.toHaveProperty("OPENAI_API_KEY");
  });

  it("ignores non-string binding values (Workers env objects)", () => {
    const env = parseEnv({ DB: { prepare() {} } as unknown as string, PORT: "4000" });
    expect(env.PORT).toBe(4000);
  });
});
