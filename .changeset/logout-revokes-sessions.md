---
"@groot/core": minor
"groot": minor
---

Logout ends every session of the account, not only the cookie in the browser
that asked. Users gain a `tokenVersion`, a session token carries the value it
was minted with, and `requireSession` refuses a token from an older one. So a
stolen bearer token stops working when its owner logs out, where before it
stayed valid for up to 30 days and nothing could revoke it.

A token minted before this change carries no version and counts as
generation 0, as existing rows do, so upgrading signs nobody out. Existing
tokens keep working until their account logs out.

`endSession()` is now async; the logout route awaits it. Every sign-in mints
its token for the account's current generation, the deprecated service-level
ones included, so none hands out a token that logout has superseded.
