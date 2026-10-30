---
"@groot/core": major
"@groot/shell": major
---

The server owns passkey policy; the client renders it.

- **`@groot/core`**: `GET /api/v1/passkey/list`, `POST /register/verify` and `PATCH /:id` return `PasskeySummary` = `{ id, credentialName, kind, label, backedUp, canDelete, lastUsedAt, createdAt }`. `kind` (`"security-key" | "synced" | "device"`) and `label` come from the new `describePasskey()` in `passkey/webauthn.utils`; `canDelete` is `false` for a user's last passkey, which the server already refused to delete. The raw `userId`, `counter`, `transports`, `deviceType` and `updatedAt` fields are no longer returned; read the `passkeys` table if you need them. No schema change.
- **`@groot/core`**: `POST /login/verify` no longer accepts `email` (nothing read it; extra keys are ignored), and `verifyAuthentication()` drops the parameter. `POST /login/options` keeps its optional `email`. Removed the unused `VerifyRegistrationDTO`, `VerifyAuthenticationDTO`, `GenerateAuthenticationOptionsDTO` and `UpdatePasskeyNameDTO` types from `passkey/passkey.schema`; use `z.infer<typeof …Schema>`.
- **`@groot/shell`**: the `Passkey` type in `services/passkey` is the summary above. `PasskeyManager` picks the icon from `kind`, shows `label`, and disables Delete when `canDelete` is false (it used to check a `deviceType === "platform"` value the server never stores, and warned as if the last passkey could be deleted). Removed `passkeyService.isPasskeySupported()` and `passkeyService.isPlatformAuthenticatorAvailable()`; call `window.PublicKeyCredential` directly or use `browserSupportsWebAuthn()` from `@simplewebauthn/browser`.
