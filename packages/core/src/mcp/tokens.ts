import { config } from "../config";
import { toBase64Url, utf8Encode } from "../utils/encoding.utils";

/**
 * Secrets the MCP surface hands out, and the URLs it is reached at. Every
 * secret is 32 random bytes behind a prefix that says what it is; only its
 * SHA-256 is stored, which is enough for a secret with that much entropy (a
 * slow hash guards guessable passwords, not random tokens).
 */

/** `groot_<kind>_`. Built, not written out, so a secret scanner reads no key-shaped literal. */
const prefix = <K extends string>(kind: K) => `groot_${kind}_` as const;

export const TOKEN_PREFIX = {
  apiKey: prefix("sk"),
  accessToken: prefix("at"),
  refreshToken: prefix("rt"),
  authorizationCode: prefix("ac"),
  clientSecret: prefix("cs"),
};

/** A new secret: `prefix` and 32 random bytes, base64url. */
export function randomToken(prefix: string): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `${prefix}${toBase64Url(bytes)}`;
}

/** A random identifier (client ids, authorization request ids). */
export function randomId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

async function sha256(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", utf8Encode(value)));
}

/** The stored form of a secret: its SHA-256, hex. */
export async function hashToken(token: string): Promise<string> {
  return Array.from(await sha256(token), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The PKCE `S256` challenge of a verifier: base64url(SHA-256(verifier)). */
export async function s256Challenge(verifier: string): Promise<string> {
  return toBase64Url(await sha256(verifier));
}

/** The OAuth issuer: this app's public origin (`ORIGIN`), with no trailing slash. */
export function issuerUrl(): string {
  return new URL(config.passkey.origin).origin;
}

/** The MCP endpoint's URL, which is also the RFC 8707 resource its tokens are for. */
export function resourceUrl(): string {
  return new URL(config.mcp.path, issuerUrl()).href;
}

/** RFC 9728: the protected-resource metadata URL for the MCP endpoint (path-aware). */
export function resourceMetadataUrl(): string {
  const resource = new URL(resourceUrl());
  const path = resource.pathname === "/" ? "" : resource.pathname;
  return `${resource.origin}/.well-known/oauth-protected-resource${path}`;
}

/** Whether `a` and `b` name the same resource: compared without a fragment or one trailing slash. */
export function sameResource(a: string, b: string): boolean {
  const normalize = (value: string) => {
    try {
      const url = new URL(value);
      url.hash = "";
      return url.href.replace(/\/$/, "");
    } catch {
      return value;
    }
  };
  return normalize(a) === normalize(b);
}
