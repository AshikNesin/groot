---
"groot": patch
---

**Read this before upgrading to 3.4.** Two things change for an existing
install, and one of them stops the app from starting:

- **`ADMIN_AUTH_KEY` must be at least 32 characters in production**, the same
  floor as `JWT_SECRET_KEY`. Set a longer one before you start the new
  version, or it refuses to boot. Development and test are unaffected.
- **There are admins now.** The jobs dashboard and its API answer only an admin.
  The migration makes the account with the lowest id an admin, so someone can
  still open the dashboard after upgrading. Accounts created through first-run
  setup or `pnpm db:seed` are admins from the start.

  Accounts created any other way are not admins, and there is no page to
  promote one yet. Until there is, set `is_admin` on the user's row.

Also: this release adds five database migrations. They apply on boot as usual,
and nobody is signed out by them. A `CORS_ALLOWED_ORIGINS` that was left empty
now allows only the app's own `ORIGIN`; a frontend on another origin has to be
listed.
