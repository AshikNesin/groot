---
"groot": minor
"@groot/core": patch
"@groot/shell": patch
"@groot/ui": patch
"@groot/jobs": patch
"@groot/ai": patch
---

chore(deps): upgrade dependencies to the versions tiny-agents runs

Every dependency groot shares with tiny-agents now matches its version, so a
sync no longer conflicts on version ranges.

- **Majors.** Vite+ 1.4 with Vitest 5, Sentry 11 (`@sentry/node`,
  `@sentry/cloudflare` and the build plugins), SimpleWebAuthn 14,
  better-sqlite3 13, jsdom 30, `@testing-library/jest-dom` 7,
  `@hookform/resolvers` 6, `@types/node` 26, changesets 3 (with
  `@changesets/changelog-github` 1) and `openai` 7.
- **Minors and patches.** React 19.3, radix-ui 1.8, lucide-react 1.61, zod 4.6,
  TanStack Query 5.104, the CodeMirror pins, pi-ai 1.4 and the rest.
- **Call sites.** Sentry 11 dropped `sendDefaultPii`; its `dataCollection`
  defaults already attach user info, cookies and headers, so both entries just
  drop the option. SimpleWebAuthn 14 renamed `AuthenticatorTransportFuture` to
  `AuthenticatorTransport`.
- **Changesets 3** skips private packages unless asked, so
  `.changeset/config.json` sets `privatePackages: { version: true, tag: false }`
  to keep versioning the private kit packages (tags still come from the
  release workflow).
