import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { eq, sql } from "drizzle-orm";
import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
import { isoCBOR } from "@simplewebauthn/server/helpers";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { api, signIn } from "./client";
import { createTestApp } from "./kit-app";
import { createSoftPasskey } from "../fixtures/passkey";
import { setConfig } from "@groot/core/config";
import { db, passkeys } from "@groot/core/database";
import { deletePasskey, listPasskeys } from "@groot/core/passkey/passkey.service";

const app = createTestApp();

interface PasskeyRow {
  id: number;
  credentialName: string | null;
  kind: string;
  label: string;
  canDelete: boolean;
}

async function storePasskey(
  userId: number,
  values: { transports: string[]; deviceType: string | null; credentialName: string },
) {
  await db.insert(passkeys).values({
    userId,
    credentialId: `cred-${crypto.randomUUID()}`,
    publicKey: Buffer.from([1, 2, 3]),
    ...values,
  });
}

/** clientDataJSON as a browser would send it: base64url JSON carrying the challenge. */
function clientData(challenge: string): string {
  return Buffer.from(
    JSON.stringify({ type: "webauthn.get", challenge, origin: "http://localhost:3000" }),
  ).toString("base64url");
}

/**
 * A `none`-attestation registration a real authenticator could send: a fresh
 * P-256 key for `credentialId`, signed for `challenge` on localhost.
 */
function registrationResponse(
  challenge: string,
  credentialId: Uint8Array = randomBytes(16),
): RegistrationResponseJSON {
  const { publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const coseKey = isoCBOR.encode(
    new Map<number, number | Uint8Array>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, new Uint8Array(Buffer.from(jwk.x!, "base64url"))],
      [-3, new Uint8Array(Buffer.from(jwk.y!, "base64url"))],
    ]),
  );
  const credId = Buffer.from(credentialId);
  // rpIdHash, flags (user present, user verified, attested credential data),
  // sign count, AAGUID, credential id length and id, then the COSE key.
  const authData = Buffer.concat([
    createHash("sha256").update("localhost").digest(),
    Buffer.from([0x45]),
    Buffer.alloc(4),
    Buffer.alloc(16),
    Buffer.from([0, credId.length]),
    credId,
    coseKey,
  ]);
  const attestationObject = Buffer.from(
    isoCBOR.encode(
      new Map<string, Uint8Array | string | Map<number, Uint8Array>>([
        ["fmt", "none"],
        ["attStmt", new Map()],
        ["authData", new Uint8Array(authData)],
      ]),
    ),
  );
  const clientDataJSON = Buffer.from(
    JSON.stringify({
      type: "webauthn.create",
      challenge,
      origin: "http://localhost:3000",
      crossOrigin: false,
    }),
  );
  const id = credId.toString("base64url");
  return {
    id,
    rawId: id,
    type: "public-key",
    response: {
      clientDataJSON: clientDataJSON.toString("base64url"),
      attestationObject: attestationObject.toString("base64url"),
      transports: ["internal"],
    },
    clientExtensionResults: {},
  };
}

describe("passkey API", () => {
  it("issues registration and login options", async () => {
    const { token } = await signIn(app);
    const reg = await api<{ challenge: string; rp: { id: string; name: string } }>(
      app,
      "/api/v1/passkey/register/options",
      {
        method: "POST",
        token,
      },
    );
    expect(reg.status).toBe(200);
    expect(reg.body.data?.rp).toEqual({ id: "localhost", name: "Groot" });
    expect(reg.body.data?.challenge).toBeTruthy();

    const login = await api<{ challenge: string; allowCredentials: unknown[] }>(
      app,
      "/api/v1/passkey/login/options",
      {
        method: "POST",
        json: {},
      },
    );
    expect(login.status).toBe(200);
    expect(login.body.data?.allowCredentials).toEqual([]);
    expect((await api(app, "/api/v1/passkey/register/options", { method: "POST" })).status).toBe(
      401,
    );
  });

  it.each([
    { step: "options", status: 200 },
    { step: "verify", status: 400 },
  ])("limits the $step step of a passkey sign-in", async ({ step, status }) => {
    setConfig({ rateLimits: { auth: { windowMs: 60_000, max: 2 } } });
    onTestFinished(() => void setConfig());
    const limited = createTestApp();
    const statuses: number[] = [];
    for (let i = 0; i < 3; i++) {
      const path = `/api/v1/passkey/login/${step}`;
      statuses.push((await api(limited, path, { method: "POST", json: {} })).status);
    }
    expect(statuses).toEqual([status, status, 429]);
  });

  it("does not reveal which emails belong to accounts that use passkeys", async () => {
    // `allowCredentials` used to list a user's passkeys when their email was
    // sent, and to be empty otherwise: an unauthenticated caller could probe
    // emails with it. Every request now gets the same shape, and the browser
    // offers the site's discoverable credentials on its own.
    // Its own app: the route is rate limited, and the file shares counters.
    const app = createTestApp();
    const { user, email } = await signIn(app);
    await storePasskey(user.id, {
      transports: ["internal"],
      deviceType: "singleDevice",
      credentialName: "Touch ID",
    });
    const other = await signIn(app); // an account with no passkey
    const options = async (body?: { email: string }) => {
      const res = await api<Record<string, unknown>>(app, "/api/v1/passkey/login/options", {
        method: "POST",
        json: body ?? {},
      });
      return {
        status: res.status,
        allowCredentials: res.body.data?.allowCredentials as unknown,
      };
    };

    const withPasskey = await options({ email });
    expect(withPasskey).toEqual({ status: 200, allowCredentials: [] });
    for (const same of [
      await options({ email: other.email }),
      await options({ email: "nobody@example.com" }),
      await options(),
    ]) {
      expect(same.status).toBe(200);
      expect(same.allowCredentials).toEqual(withPasskey.allowCredentials);
    }
  });

  it("rejects verification with an unknown or reused challenge", async () => {
    const { token } = await signIn(app);
    const unknown = await api(app, "/api/v1/passkey/login/verify", {
      method: "POST",
      json: {
        response: {
          id: "x",
          rawId: "x",
          type: "public-key",
          response: { clientDataJSON: clientData("nope") },
        },
      },
    });
    expect(unknown.status).toBe(400);
    expect(unknown.body.error?.message).toMatch(/Challenge not found or expired/);

    const options = await api<{ challenge: string }>(app, "/api/v1/passkey/register/options", {
      method: "POST",
      token,
    });
    const challenge = options.body.data!.challenge;
    const bogus = {
      response: {
        id: "cred",
        rawId: "cred",
        type: "public-key",
        response: { clientDataJSON: clientData(challenge), attestationObject: "AA" },
        clientExtensionResults: {},
      },
    };
    const first = await api(app, "/api/v1/passkey/register/verify", {
      method: "POST",
      json: bogus,
      token,
    });
    expect(first.status).toBe(400); // challenge consumed, attestation invalid
    expect(first.body.error?.message).not.toMatch(/Challenge not found/);
    const second = await api(app, "/api/v1/passkey/register/verify", {
      method: "POST",
      json: bogus,
      token,
    });
    expect(second.body.error?.message).toMatch(/Challenge not found or expired/);

    const malformed = await api(app, "/api/v1/passkey/login/verify", {
      method: "POST",
      json: {
        response: { id: "x", rawId: "x", type: "public-key", response: { clientDataJSON: "!!!" } },
      },
    });
    expect(malformed.status).toBe(400);
  });

  it("answers 400 to a sign-in whose credential id is not text", async () => {
    const options = await api<{ challenge: string }>(app, "/api/v1/passkey/login/options", {
      method: "POST",
      json: {},
    });
    const clientDataJSON = clientData(options.body.data!.challenge);
    const response = { id: {}, rawId: "x", type: "public-key", response: { clientDataJSON } };
    const verify = await api(app, "/api/v1/passkey/login/verify", {
      method: "POST",
      json: { response },
    });
    expect(verify.status).toBe(400);
    expect(verify.body.error?.message).toBe("Invalid WebAuthn response: malformed id");
  });

  it("signs in with a passkey, once per challenge", async () => {
    const { user } = await signIn(app);
    const passkey = await createSoftPasskey(user.id);
    const options = await api<{ challenge: string }>(app, "/api/v1/passkey/login/options", {
      method: "POST",
      json: {},
    });
    const response = passkey.assert(options.body.data!.challenge);
    const verify = () =>
      api<{ token: string; user: { id: number } }>(app, "/api/v1/passkey/login/verify", {
        method: "POST",
        json: { response },
      });

    // Two concurrent verifications of one challenge: exactly one signs in.
    const results = await Promise.all([verify(), verify()]);
    expect(results.map((r) => r.status).toSorted()).toEqual([200, 400]);
    const signedIn = results.find((r) => r.status === 200)!;
    expect(signedIn.body.data?.user.id).toBe(user.id);
    expect(signedIn.headers.get("set-cookie")).toMatch(/^token=/);
    const replayed = results.find((r) => r.status === 400)!;
    expect(replayed.body.error?.message).toMatch(/Challenge not found or expired/);

    const [row] = await db
      .select()
      .from(passkeys)
      .where(eq(passkeys.credentialId, passkey.credentialId));
    expect(row).toMatchObject({ counter: 1, lastUsedAt: new Date(Date.now()) });
  });

  it("signs in only one of two racing clones of an authenticator", async () => {
    const app = createTestApp();
    const { user } = await signIn(app);
    const passkey = await createSoftPasskey(user.id);
    const attempt = async () => {
      const options = await api<{ challenge: string }>(app, "/api/v1/passkey/login/options", {
        method: "POST",
        json: {},
      });
      return passkey.assert(options.body.data!.challenge, 1);
    };
    const responses = [await attempt(), await attempt()];

    const results = await Promise.all(
      responses.map((response) =>
        api(app, "/api/v1/passkey/login/verify", { method: "POST", json: { response } }),
      ),
    );
    expect(results.map((r) => r.status).toSorted()).toEqual([200, 401]);
  });

  it("says how to show each passkey and whether it can be deleted", async () => {
    const { token, user } = await signIn(app);
    const list = async () =>
      (await api<PasskeyRow[]>(app, "/api/v1/passkey/list", { token })).body.data!;

    await storePasskey(user.id, {
      transports: ["usb", "nfc"],
      deviceType: "singleDevice",
      credentialName: "YubiKey",
    });
    const [only] = await list();
    expect(only).toMatchObject({
      credentialName: "YubiKey",
      kind: "security-key",
      label: "Security key (USB, NFC)",
      canDelete: false,
    });
    expect(only).not.toHaveProperty("publicKey");
    expect(only).not.toHaveProperty("credentialId");

    await storePasskey(user.id, {
      transports: ["internal", "hybrid"],
      deviceType: "multiDevice",
      credentialName: "Phone",
    });
    await storePasskey(user.id, {
      transports: ["internal"],
      deviceType: "singleDevice",
      credentialName: "Laptop",
    });
    const rows = await list();
    expect(Object.fromEntries(rows.map((r) => [r.credentialName, [r.kind, r.label]]))).toEqual({
      YubiKey: ["security-key", "Security key (USB, NFC)"],
      Phone: ["synced", "Synced passkey"],
      Laptop: ["device", "Device-bound passkey"],
    });
    expect(rows.every((r) => r.canDelete)).toBe(true);

    for (const row of rows.slice(1)) {
      expect(
        (await api(app, `/api/v1/passkey/${row.id}`, { method: "DELETE", token })).status,
      ).toBe(204);
    }
    const [last] = await list();
    expect(last!.canDelete).toBe(false);
    const refused = await api(app, `/api/v1/passkey/${last!.id}`, { method: "DELETE", token });
    expect(refused.status).toBe(400);
    expect(refused.body.error?.message).toMatch(/last passkey/);

    const renamed = await api<PasskeyRow>(app, `/api/v1/passkey/${last!.id}`, {
      method: "PATCH",
      json: { credentialName: "Renamed" },
      token,
    });
    expect(renamed.body.data).toMatchObject({ credentialName: "Renamed", canDelete: false });
  });

  it("never deletes the last passkey, even when two deletes race", async () => {
    const { token, user } = await signIn(app);
    const device = { transports: ["internal"], deviceType: "singleDevice" };
    await storePasskey(user.id, { ...device, credentialName: "A" });
    await storePasskey(user.id, { ...device, credentialName: "B" });
    const rows = (await api<PasskeyRow[]>(app, "/api/v1/passkey/list", { token })).body.data!;

    const results = await Promise.all(
      rows.map((row) => api(app, `/api/v1/passkey/${row.id}`, { method: "DELETE", token })),
    );
    expect(results.map((r) => r.status).toSorted()).toEqual([204, 400]);
    expect(await db.select().from(passkeys).where(eq(passkeys.userId, user.id))).toHaveLength(1);
  });

  it("answers 404 to the second of two racing deletes of one passkey", async () => {
    const { user } = await signIn(createTestApp());
    const device = { transports: ["internal"], deviceType: "singleDevice" };
    await storePasskey(user.id, { ...device, credentialName: "A" });
    await storePasskey(user.id, { ...device, credentialName: "B" });
    const [passkey] = await listPasskeys({ userId: user.id });

    const remove = () => deletePasskey({ userId: user.id, passkeyId: passkey!.id });
    const results = await Promise.allSettled([remove(), remove()]);
    expect(results).toMatchObject([
      { status: "fulfilled" },
      { status: "rejected", reason: { statusCode: 404, message: "Passkey not found" } },
    ]);
  });

  it("verifies a challenge only for what it was issued for", async () => {
    const { token, user } = await signIn(app);
    const passkey = await createSoftPasskey(user.id);

    // A registration challenge does not sign anyone in.
    const reg = await api<{ challenge: string }>(app, "/api/v1/passkey/register/options", {
      method: "POST",
      token,
    });
    const signInWithReg = await api(app, "/api/v1/passkey/login/verify", {
      method: "POST",
      json: { response: passkey.assert(reg.body.data!.challenge) },
    });
    expect(signInWithReg.status).toBe(400);
    expect(signInWithReg.body.error?.message).toMatch(/Challenge not found or expired/);

    // A sign-in challenge does not register a passkey.
    const login = await api<{ challenge: string }>(app, "/api/v1/passkey/login/options", {
      method: "POST",
      json: {},
    });
    const registerWithLogin = await api(app, "/api/v1/passkey/register/verify", {
      method: "POST",
      json: {
        response: {
          id: "cred",
          rawId: "cred",
          type: "public-key",
          response: {
            clientDataJSON: clientData(login.body.data!.challenge),
            attestationObject: "AA",
          },
          clientExtensionResults: {},
        },
      },
      token,
    });
    expect(registerWithLogin.status).toBe(400);
    expect(registerWithLogin.body.error?.message).toMatch(/Challenge not found or expired/);
  });

  it("lists, renames and guards passkeys per user", async () => {
    const { token } = await signIn(app);
    expect((await api(app, "/api/v1/passkey/list", { token })).body.data).toEqual([]);
    expect((await api(app, "/api/v1/passkey/999", { method: "DELETE", token })).status).toBe(404);
    expect(
      (
        await api(app, "/api/v1/passkey/abc", {
          method: "PATCH",
          json: { credentialName: "x" },
          token,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await api(app, "/api/v1/passkey/999", {
          method: "PATCH",
          json: { credentialName: "x" },
          token,
        })
      ).status,
    ).toBe(404);
  });

  it("answers 404, not 500, when a passkey is deleted while it is being renamed", async () => {
    // Renaming checks ownership, then writes. Another session can delete the
    // passkey in between, and the write then finds no row.
    const { user, token } = await signIn(app);
    await storePasskey(user.id, {
      transports: ["internal"],
      deviceType: "singleDevice",
      credentialName: "Before",
    });
    const [row] = await db
      .select({ id: passkeys.id })
      .from(passkeys)
      .where(eq(passkeys.userId, user.id));
    const { id } = row!;

    // The race is "deleted between the check and the write". Hook the write:
    // just before the rename's UPDATE runs, the row is removed, as a
    // concurrent delete would have done.
    const realUpdate = db.update.bind(db);
    const updateSpy = vi.spyOn(db, "update");
    let raced = false;
    updateSpy.mockImplementation(((table: Parameters<typeof db.update>[0]) => {
      const builder = realUpdate(table);
      if (raced || table !== passkeys) return builder;
      raced = true;
      // Run the competing delete now, synchronously, before the UPDATE is built on.
      db.delete(passkeys).where(eq(passkeys.id, id)).run();
      return builder;
    }) as typeof db.update);

    try {
      const renamed = await api(app, `/api/v1/passkey/${id}`, {
        method: "PATCH",
        json: { credentialName: "After" },
        token,
      });
      // Deleted before the write ran.
      expect(raced).toBe(true);
      expect(await db.select().from(passkeys).where(eq(passkeys.id, id))).toHaveLength(0);
      expect(renamed.status).toBe(404);
    } finally {
      updateSpy.mockRestore();
    }
  });

  it("registers a passkey and words the 409 when the same credential is registered twice, even racing", async () => {
    const { token } = await signIn(app);
    const options = await api<{ challenge: string }>(app, "/api/v1/passkey/register/options", {
      method: "POST",
      token,
    });
    expect(options.status).toBe(200);
    const credentialId = randomBytes(16);

    const first = await api<{ id: number; credentialName: string }>(
      app,
      "/api/v1/passkey/register/verify",
      {
        method: "POST",
        json: { response: registrationResponse(options.body.data!.challenge, credentialId) },
        token,
      },
    );
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({ credentialName: "Security key" });

    // The same credential again, one after the other: a worded 409.
    const secondOptions = await api<{ challenge: string }>(
      app,
      "/api/v1/passkey/register/options",
      { method: "POST", token },
    );
    const second = await api(app, "/api/v1/passkey/register/verify", {
      method: "POST",
      json: {
        response: registrationResponse(secondOptions.body.data!.challenge, credentialId),
        credentialName: "Second",
      },
      token,
    });
    expect(second.status).toBe(409);
    expect(second.body.error?.message).toMatch(/already registered/);
    expect(
      await db
        .select()
        .from(passkeys)
        .where(eq(passkeys.credentialId, credentialId.toString("base64url"))),
    ).toHaveLength(1);

    // Another request lands the same credential between this one's checks and
    // its insert (a real race on an async driver such as D1). A temporary
    // trigger plays that request, so the race runs the same way every time.
    // The refusal still names the passkey, not the unique index's column.
    const racing = randomBytes(16).toString("base64url");
    await db.run(
      sql.raw(`CREATE TEMP TRIGGER passkey_race BEFORE INSERT ON passkeys
        WHEN NEW.credential_id = '${racing}' AND NOT EXISTS
          (SELECT 1 FROM passkeys WHERE credential_id = NEW.credential_id)
        BEGIN
          INSERT INTO passkeys (user_id, credential_id, public_key, created_at, updated_at)
          VALUES (NEW.user_id, NEW.credential_id, NEW.public_key, NEW.created_at, NEW.updated_at);
        END`),
    );
    try {
      const racedOptions = await api<{ challenge: string }>(
        app,
        "/api/v1/passkey/register/options",
        { method: "POST", token },
      );
      const raced = await api(app, "/api/v1/passkey/register/verify", {
        method: "POST",
        json: {
          response: registrationResponse(
            racedOptions.body.data!.challenge,
            Buffer.from(racing, "base64url"),
          ),
        },
        token,
      });
      expect(raced.status).toBe(409);
      expect(raced.body.error?.message).toMatch(/already registered/);
    } finally {
      await db.run(sql.raw("DROP TRIGGER passkey_race"));
    }
    expect(await db.select().from(passkeys).where(eq(passkeys.credentialId, racing))).toHaveLength(
      1,
    );
  });
});
